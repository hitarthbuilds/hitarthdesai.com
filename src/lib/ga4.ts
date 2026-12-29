import "server-only";
import { createSign } from "node:crypto";

/**
 * Reads the site's GA4 numbers for /admin/analytics, through the Google Analytics Data API and a
 * read-only service account. Needs GA4_PROPERTY_ID (the number, not the G- tag) and
 * GA4_SERVICE_ACCOUNT (the whole JSON key file).
 */
export const RANGES = [7, 28, 90] as const;
export type Days = (typeof RANGES)[number];

export const ga4Configured = () => Boolean(process.env.GA4_PROPERTY_ID && process.env.GA4_SERVICE_ACCOUNT);

/** An error whose message is safe and useful to show in the panel. */
export class Ga4Error extends Error {}

type Account = { client_email: string; private_key: string };

function account(): Account {
  let parsed: Partial<Account> | null = null;
  try {
    parsed = JSON.parse(process.env.GA4_SERVICE_ACCOUNT ?? "");
  } catch {
    // Reported below, without echoing the key.
  }
  if (!parsed?.client_email || !parsed.private_key) {
    throw new Ga4Error("GA4_SERVICE_ACCOUNT isn't a valid key file. Paste the whole JSON file, from { to }.");
  }
  return parsed as Account;
}

let token: { value: string; expires: number } | null = null;

async function accessToken() {
  if (token && token.expires > Date.now()) return token.value;
  const { client_email, private_key } = account();
  const now = Math.floor(Date.now() / 1000);
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const unsigned = `${encode({ alg: "RS256", typ: "JWT" })}.${encode({
    iss: client_email,
    scope: "https://www.googleapis.com/auth/analytics.readonly",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  })}`;
  let signature: string;
  try {
    signature = createSign("RSA-SHA256").update(unsigned).sign(private_key, "base64url");
  } catch {
    throw new Ga4Error("The private key in GA4_SERVICE_ACCOUNT is damaged. Paste the JSON file again, unedited.");
  }
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${signature}` }),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Ga4Error("Google didn't accept the service account key. It may have been deleted; create a new one.");
  const body = (await res.json()) as { access_token: string; expires_in: number };
  token = { value: body.access_token, expires: Date.now() + (body.expires_in - 120) * 1000 };
  return token.value;
}

type Report = {
  rows?: { dimensionValues?: { value: string }[]; metricValues?: { value: string }[] }[];
  metadata?: { timeZone?: string };
};

/**
 * Google allows ten reports at once per property, and a batch holds up to five, so at most two calls
 * run at a time and the rest wait their turn.
 */
let running = 0;
const waiting: (() => void)[] = [];

async function call<T>(method: string, body: object): Promise<T> {
  if (running >= 2) await new Promise<void>((resolve) => waiting.push(resolve));
  else running++;
  try {
    return await request<T>(method, body);
  } finally {
    // Hand the place to the next in line, or give it up.
    const next = waiting.shift();
    if (next) next();
    else running--;
  }
}

async function request<T>(method: string, body: object, tries = 3): Promise<T> {
  const property = (process.env.GA4_PROPERTY_ID ?? "").trim().replace(/^properties\//, "");
  if (!/^\d+$/.test(property)) throw new Ga4Error("GA4_PROPERTY_ID should be only digits. The G-… code is the tag, not the property.");
  const res = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${property}:${method}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${await accessToken()}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  if (res.ok) return (await res.json()) as T;
  const text = await res.text();
  // Another copy of the site may be asking at the same moment.
  if (res.status === 429 && /concurrent/i.test(text) && tries > 1) {
    await new Promise((resolve) => setTimeout(resolve, 1200));
    return request<T>(method, body, tries - 1);
  }
  console.error("[ga4]", method, res.status, text.slice(0, 500));
  if (/SERVICE_DISABLED|has not been used in project/.test(text)) {
    throw new Ga4Error("The Google Analytics Data API is off in your Google Cloud project. Enable it, wait a few minutes and reload.");
  }
  if (res.status === 403) {
    throw new Ga4Error(`Google Analytics refused access. Check the property ID, and that ${account().client_email} is added as a Viewer on that property.`);
  }
  if (res.status === 429) throw new Ga4Error("Google Analytics' request limit is used up for now. Try again in an hour.");
  throw new Ga4Error(`Google Analytics returned an error (${res.status}). Try again in a few minutes.`);
}

const names = (...list: string[]) => list.map((name) => ({ name }));
const dims = (row: NonNullable<Report["rows"]>[number]) => (row.dimensionValues ?? []).map((d) => d.value);
const nums = (row: NonNullable<Report["rows"]>[number]) => (row.metricValues ?? []).map((m) => Number(m.value));

/** What counts as someone taking an interest (sent by components/Tracking.tsx). */
const ACTIONS: Record<string, string> = {
  generate_lead: "Sent you a project enquiry",
  contact_click: "Clicked to contact you",
  resume_download: "Downloaded your résumé",
  social_click: "Opened your GitHub, X or other profile",
  select_content: "Opened a project or post",
  outbound_click: "Clicked another outside link",
};

export type Totals = { visitors: number; stayed: number; visits: number; views: number; seconds: number };
export type Ranked = { name: string; n: number };
export type Visit = { at: string; place: string; source: string; landing: string; device: string; n: number };
export type Overview = {
  now: Totals;
  before: Totals;
  timeZone: string;
  today: number;
  /** Visitors per full day, oldest first. */
  days: { date: string; visitors: number }[];
  sources: Ranked[];
  places: Ranked[];
  pages: Ranked[];
  devices: Ranked[];
  actions: Ranked[];
  visits: Visit[];
};

const known = (value: string | undefined) => (value && !/^\((not set|other)\)$/.test(value) ? value : "");
const place = (city: string, country: string) => [known(city), known(country)].filter(Boolean).join(", ") || "Unknown place";
const sourceName = (source: string) => (source === "(direct)" ? "Direct (typed it, or an app hid the link)" : known(source) || "Unknown");
const pageName = (path: string) => (path === "/" ? "Home" : known(path) || "Unknown page");

const is = (fieldName: string, value: string) => ({ filter: { fieldName, stringFilter: { value } } });

/** Builds report filters. Abroad means a known country other than India; "(not set)" is nearly always a bot. */
function visitorsFrom(abroad: boolean) {
  const outside = abroad ? ["India", "(not set)"].map((c) => ({ notExpression: is("country", c) })) : [];
  return (...also: object[]) => {
    const expressions = [...outside, ...also];
    return expressions.length ? { dimensionFilter: { andGroup: { expressions } } } : {};
  };
}

async function loadOverview(days: Days, abroad: boolean): Promise<Overview> {
  const where = visitorsFrom(abroad);
  // Full days only, so the comparison is fair; today is shown separately.
  const current = { startDate: `${days}daysAgo`, endDate: "yesterday" };
  const recent = { startDate: `${days}daysAgo`, endDate: "today" };
  const previous = { startDate: `${days * 2}daysAgo`, endDate: `${days + 1}daysAgo` };
  const top = (dimensions: string[], metric: string, limit = 10) => ({
    dateRanges: [recent],
    ...where(),
    dimensions: names(...dimensions),
    metrics: names(metric),
    orderBys: [{ metric: { metricName: metric }, desc: true }],
    limit,
  });
  const totals = (range: object) => ({
    dateRanges: [range],
    ...where(),
    metrics: names("activeUsers", "engagedSessions", "sessions", "screenPageViews", "averageSessionDuration"),
  });

  // The API takes at most five reports per batch.
  const [a, b] = await Promise.all([
    call<{ reports: Report[] }>("batchRunReports", {
      requests: [
        totals(current),
        totals(previous),
        { dateRanges: [recent], ...where(), dimensions: names("date"), metrics: names("activeUsers"), limit: 100 },
        top(["sessionSource"], "sessions"),
        top(["city", "country"], "activeUsers"),
      ],
    }),
    call<{ reports: Report[] }>("batchRunReports", {
      requests: [
        top(["pagePath"], "userEngagementDuration"),
        top(["deviceCategory"], "activeUsers"),
        {
          ...top(["eventName"], "eventCount"),
          ...where({ filter: { fieldName: "eventName", inListFilter: { values: Object.keys(ACTIONS) } } }),
        },
        {
          dateRanges: [recent],
          dimensions: names("dateHourMinute", "city", "country", "sessionSource", "landingPage", "deviceCategory"),
          metrics: names("sessions"),
          orderBys: [{ dimension: { dimensionName: "dateHourMinute" }, desc: true }],
          // Sessions are listed once, at the minute they began.
          ...where({ filter: { fieldName: "eventName", stringFilter: { value: "session_start" } } }),
          limit: 40,
        },
      ],
    }),
  ]);
  const [now, before, daily, sources, places] = a.reports;
  const [pages, devices, actions, visits] = b.reports;

  const readTotals = (report: Report): Totals => {
    const [visitors = 0, stayed = 0, sessions = 0, views = 0, seconds = 0] = report.rows?.[0] ? nums(report.rows[0]) : [];
    return { visitors, stayed, visits: sessions, views, seconds };
  };
  const ranked = (report: Report, name: (d: string[]) => string): Ranked[] =>
    (report.rows ?? []).map((row) => ({ name: name(dims(row)), n: nums(row)[0] }));

  // Days without visitors are missing from the report, so fill them in.
  const timeZone = daily.metadata?.timeZone ?? "UTC";
  const todayKey = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const byDay = new Map((daily.rows ?? []).map((row) => [dims(row)[0], nums(row)[0]]));
  const onDay = (iso: string) => byDay.get(iso.replaceAll("-", "")) ?? 0;
  const series = Array.from({ length: days }, (_, i) => {
    const date = new Date(`${todayKey}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() - days + i);
    const iso = date.toISOString().slice(0, 10);
    return { date: iso, visitors: onDay(iso) };
  });

  return {
    now: readTotals(now),
    before: readTotals(before),
    timeZone,
    today: onDay(todayKey),
    days: series,
    sources: ranked(sources, ([s]) => sourceName(s)),
    places: ranked(places, ([city, country]) => place(city, country)),
    // Seconds to minutes; pages closed straight away drop out, which hides most bots.
    pages: ranked(pages, ([path]) => pageName(path)).map((p) => ({ ...p, n: Math.round(p.n / 60) })).filter((p) => p.n > 0),
    devices: ranked(devices, ([d]) => d),
    actions: ranked(actions, ([e]) => ACTIONS[e] ?? e),
    visits: (visits.rows ?? []).map((row) => {
      const [at, city, country, source, landing, device] = dims(row);
      return { at, place: place(city, country), source: sourceName(source), landing: pageName(landing), device, n: nums(row)[0] };
    }),
  };
}

/** Sections of the home page (Tracking.tsx sends their ids), as a visitor would describe them. */
const SECTIONS: Record<string, string> = {
  home: "Top of the page",
  paths: "Pathways",
  manifesto: "Manifesto",
  work: "Selected work",
  field: "Field",
  practice: "Practice",
  writing: "Field notes",
  personal: "After hours",
  contact: "Contact",
};

export type Behaviour = {
  /** People who got to each stage. Not strictly one after another: some skip straight to contact. */
  stages: Ranked[];
  /** Of the people who started a page, how many reached 25, 50, 75 and 100 % of it. */
  reading: { page: string; reached: [number, number, number, number] }[];
  sections: Ranked[];
  clicks: Ranked[];
};

async function loadBehaviour(days: Days, abroad: boolean): Promise<Behaviour> {
  const where = visitorsFrom(abroad);
  const dateRanges = [{ startDate: `${days}daysAgo`, endDate: "today" }];
  const count = (metric: string, dimensions: string[], ...filters: object[]) => ({
    dateRanges,
    ...where(...filters),
    ...(dimensions.length ? { dimensions: names(...dimensions) } : {}),
    metrics: names(metric),
    orderBys: [{ metric: { metricName: metric }, desc: true }],
    limit: 200,
  });
  const event = (name: string) => is("eventName", name);
  const [a, b] = await Promise.all([
    call<{ reports: Report[] }>("batchRunReports", {
      requests: [
        count("totalUsers", ["pagePath", "customEvent:percent"], event("read_progress")),
        count("totalUsers", ["customEvent:section"], event("section_view")),
        count("eventCount", ["customEvent:destination"], event("nav_click")),
        count("eventCount", ["customEvent:control"], event("ui_click")),
      ],
    }),
    call<{ reports: Report[] }>("batchRunReports", {
      requests: [
        count("activeUsers", []),
        count("totalUsers", [], event("read_progress"), is("customEvent:percent", "50")),
        count("totalUsers", [], event("contact_click")),
        count("totalUsers", [], is("pagePath", "/contact")),
        count("totalUsers", [], event("generate_lead")),
      ],
    }),
  ]);
  const [progress, sections, nav, buttons] = a.reports;
  const labels = ["Visited", "Read at least half of a post or project", "Clicked to contact you", "Opened the project form", "Sent the project form"];

  const reading = new Map<string, [number, number, number, number]>();
  for (const row of progress.rows ?? []) {
    const [path, percent] = dims(row);
    const mark = [25, 50, 75, 100].indexOf(Number(percent));
    if (mark < 0) continue;
    const reached = reading.get(path) ?? [0, 0, 0, 0];
    reached[mark] = nums(row)[0];
    reading.set(path, reached);
  }
  const list = (report: Report, name: (value: string) => string): Ranked[] =>
    (report.rows ?? []).filter((row) => known(dims(row)[0])).map((row) => ({ name: name(dims(row)[0]), n: nums(row)[0] }));
  return {
    stages: b.reports.map((report, i) => ({ name: labels[i], n: report.rows?.[0] ? nums(report.rows[0])[0] : 0 })),
    reading: [...reading]
      .map(([path, reached]) => ({ page: pageName(path), reached }))
      .sort((x, y) => y.reached[0] - x.reached[0] || y.reached[3] - x.reached[3])
      .slice(0, 12),
    sections: list(sections, (s) => SECTIONS[s] ?? s),
    clicks: [...list(nav, (d) => (d.startsWith("#") ? `Jumped to ${SECTIONS[d.slice(1)] ?? d}` : `Went to ${d}`)), ...list(buttons, (c) => `Pressed “${c}”`)]
      .sort((x, y) => y.n - x.n)
      .slice(0, 10),
  };
}

export type LinkStats = Record<string, { visits: number; stayed: number; enquiries: number }>;

/** What each tagged link (lib/links.ts) brought in over the last year. Its code is the campaign name. */
async function loadLinkStats(): Promise<LinkStats> {
  const range = { dateRanges: [{ startDate: "365daysAgo", endDate: "today" }], limit: 1000 };
  const { reports } = await call<{ reports: Report[] }>("batchRunReports", {
    requests: [
      { ...range, dimensions: names("sessionCampaignName"), metrics: names("sessions", "engagedSessions") },
      { ...range, dimensions: names("sessionCampaignName"), metrics: names("eventCount"), dimensionFilter: is("eventName", "generate_lead") },
    ],
  });
  const stats: LinkStats = {};
  for (const row of reports[0].rows ?? []) {
    const [visits = 0, stayed = 0] = nums(row);
    stats[dims(row)[0]] = { visits, stayed, enquiries: 0 };
  }
  for (const row of reports[1].rows ?? []) {
    const entry = stats[dims(row)[0]];
    if (entry) entry.enquiries = nums(row)[0];
  }
  return stats;
}

export type Live = { visitors: number; rows: { place: string; page: string; device: string; n: number }[] };

/** People on the site in the last 30 minutes. */
async function loadLive(): Promise<Live> {
  const [total, detail] = await Promise.all([
    call<Report>("runRealtimeReport", { metrics: names("activeUsers") }),
    call<Report>("runRealtimeReport", {
      dimensions: names("city", "country", "unifiedScreenName", "deviceCategory"),
      metrics: names("activeUsers"),
      limit: 15,
    }),
  ]);
  return {
    visitors: total.rows?.[0] ? nums(total.rows[0])[0] : 0,
    rows: (detail.rows ?? []).map((row) => {
      const [city, country, page, device] = dims(row);
      return { place: place(city, country), page: known(page) || "Unknown page", device, n: nums(row)[0] };
    }),
  };
}

/** Remembers a result for a while, so reloading the page doesn't use up Google's quota. */
const cache = new Map<string, { until: number; value: Promise<unknown> }>();
function remember<T>(key: string, seconds: number, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && hit.until > Date.now()) return hit.value as Promise<T>;
  const value = load();
  cache.set(key, { until: Date.now() + seconds * 1000, value });
  value.catch(() => cache.delete(key));
  return value;
}

export const getOverview = (days: Days, abroad: boolean) => remember(`overview:${days}:${abroad}`, 300, () => loadOverview(days, abroad));
export const getBehaviour = (days: Days, abroad: boolean) => remember(`behaviour:${days}:${abroad}`, 300, () => loadBehaviour(days, abroad));
export const getLinkStats = () => remember("links", 300, loadLinkStats);
export const getLive = () => remember("live", 30, loadLive);
