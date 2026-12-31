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

async function call<T>(method: string, body: object): Promise<T> {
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

async function loadOverview(days: Days, abroad: boolean): Promise<Overview> {
  // Abroad means a known country other than India; "(not set)" is nearly always a bot.
  const not = (value: string) => ({ notExpression: { filter: { fieldName: "country", stringFilter: { value } } } });
  const outside = abroad ? [not("India"), not("(not set)")] : [];
  const where = (...also: object[]) => {
    const expressions = [...outside, ...also];
    return expressions.length ? { dimensionFilter: { andGroup: { expressions } } } : {};
  };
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

export type SourceQuality = { name: string; visits: number; stayed: number; seconds: number; enquiries: number };
export type LandingQuality = { name: string; visits: number; stayed: number; enquiries: number };
export type Deeper = {
  /** Visitors, how many of them opened each selling page, and how many enquiries were sent. */
  reach: { label: string; n: number }[];
  /** Where visits came from, with how many stayed and how many ended in an enquiry. */
  sources: SourceQuality[];
  /** The first page of a visit, likewise. */
  landings: LandingQuality[];
  countries: { name: string; visitors: number; stayed: number }[];
  /** People on their first visit, and people coming back. */
  fresh: number;
  returning: number;
};

/** The pages a visitor passes on the way to writing in, in the order the site leads them. */
const SELLING: [string, string][] = [
  ["/work", "Opened Work"],
  ["/pricing", "Opened Plans"],
  ["/contact", "Opened Contact"],
];

/** A second look at the same period: not how many came, but which of them stayed and wrote in. */
async function loadDeeper(days: Days, abroad: boolean): Promise<Deeper> {
  const not = (value: string) => ({ notExpression: { filter: { fieldName: "country", stringFilter: { value } } } });
  const outside = abroad ? [not("India"), not("(not set)")] : [];
  const where = (...also: object[]) => {
    const expressions = [...outside, ...also];
    return expressions.length ? { dimensionFilter: { andGroup: { expressions } } } : {};
  };
  const range = { dateRanges: [{ startDate: `${days}daysAgo`, endDate: "today" }] };
  const enquiry = { filter: { fieldName: "eventName", stringFilter: { value: "generate_lead" } } };
  const by = (dimension: string, metrics: string[], limit: number, ...filters: object[]) => ({
    ...range,
    ...where(...filters),
    dimensions: names(dimension),
    metrics: names(...metrics),
    orderBys: [{ metric: { metricName: metrics[0] }, desc: true }],
    limit,
  });

  // The API takes at most five reports per batch.
  const [a, b] = await Promise.all([
    call<{ reports: Report[] }>("batchRunReports", {
      requests: [
        { ...range, ...where(), metrics: names("activeUsers") },
        by("sessionSource", ["sessions", "engagedSessions", "averageSessionDuration"], 12),
        by("landingPage", ["sessions", "engagedSessions"], 12),
        // Visits in which an enquiry was sent, by where the visit came from and where it began.
        by("sessionSource", ["sessions"], 50, enquiry),
        by("landingPage", ["sessions"], 50, enquiry),
      ],
    }),
    call<{ reports: Report[] }>("batchRunReports", {
      requests: [
        by("country", ["activeUsers", "engagedSessions"], 10),
        by("newVsReturning", ["activeUsers"], 5),
        by("pagePath", ["activeUsers"], 10, { filter: { fieldName: "pagePath", inListFilter: { values: SELLING.map(([path]) => path) } } }),
        { ...range, ...where(enquiry), metrics: names("eventCount") },
      ],
    }),
  ]);
  const [total, sources, landings, sourceLeads, landingLeads] = a.reports;
  const [countries, loyalty, selling, leads] = b.reports;

  const first = (report: Report) => (report.rows?.[0] ? nums(report.rows[0])[0] : 0);
  const lookup = (report: Report) => new Map((report.rows ?? []).map((row) => [dims(row)[0], nums(row)[0]]));
  const fromSource = lookup(sourceLeads);
  const fromLanding = lookup(landingLeads);
  const reached = lookup(selling);
  const users = lookup(loyalty);

  return {
    reach: [{ label: "Visited", n: first(total) }, ...SELLING.map(([path, label]) => ({ label, n: reached.get(path) ?? 0 })), { label: "Sent an enquiry", n: first(leads) }],
    sources: (sources.rows ?? []).map((row) => {
      const [visits, stayed, seconds] = nums(row);
      return { name: sourceName(dims(row)[0]), visits, stayed, seconds, enquiries: fromSource.get(dims(row)[0]) ?? 0 };
    }),
    landings: (landings.rows ?? []).map((row) => {
      const [visits, stayed] = nums(row);
      return { name: pageName(dims(row)[0]), visits, stayed, enquiries: fromLanding.get(dims(row)[0]) ?? 0 };
    }),
    countries: (countries.rows ?? []).map((row) => ({ name: known(dims(row)[0]) || "Unknown", visitors: nums(row)[0], stayed: nums(row)[1] })),
    fresh: users.get("new") ?? 0,
    returning: users.get("returning") ?? 0,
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
export const getLive = () => remember("live", 30, loadLive);
export const getDeeper = (days: Days, abroad: boolean) => remember(`deeper:${days}:${abroad}`, 300, () => loadDeeper(days, abroad));
