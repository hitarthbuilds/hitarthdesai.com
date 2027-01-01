import "server-only";
import { createSign } from "node:crypto";

/**
 * Reads how the site does in Google Search for /admin/analytics, through the Search Console API and
 * the same read-only service account as the Visitors view. Needs GA4_SERVICE_ACCOUNT (the whole JSON
 * key file), with that account added as a user of the property in Search Console. GSC_SITE_URL names
 * the property; unset, it is sc-domain:hitarthdesai.com.
 *
 * Every figure covers the 28 days that ended three days ago, against the 28 before them: Google goes
 * on revising a day for two or three days, and counts its days in Pacific time.
 */
export const SEARCH_DAYS = 28;
export const SETTLE_DAYS = 3;
const DEFAULT_SITE = "sc-domain:hitarthdesai.com";
const API = "https://www.googleapis.com/webmasters/v3";
/** Rows asked for at once. Far more searches than this site has; past it the rarest fall into "not listed". */
const MANY = 5000;

export const gscConfigured = () => Boolean(process.env.GA4_SERVICE_ACCOUNT);

/** What GSC_SITE_URL is set to, or the default. */
export const gscSiteAsked = () => (process.env.GSC_SITE_URL ?? "").trim() || DEFAULT_SITE;

/**
 * A property as Search Console names it, or null when the text is neither of the two forms:
 * sc-domain:example.com (a domain property) or https://example.com/ (a URL-prefix property, which
 * always ends in a slash).
 */
export function siteForm(value: string): string | null {
  const text = value.trim();
  if (/^sc-domain:/i.test(text)) {
    const domain = text.slice("sc-domain:".length).toLowerCase();
    return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(domain) ? `sc-domain:${domain}` : null;
  }
  if (!/^https?:\/\//i.test(text)) return null;
  try {
    new URL(text);
  } catch {
    return null;
  }
  return text.endsWith("/") ? text : `${text}/`;
}

/** The property the panel asks for first, in Search Console's form where it has one. */
export const gscSite = () => siteForm(gscSiteAsked()) ?? gscSiteAsked();

/** Where this site's property may be filed when GSC_SITE_URL doesn't say: as a domain, or as its address. */
const OWN_SITES = [DEFAULT_SITE, "https://hitarthdesai.com/", "https://www.hitarthdesai.com/"];

/**
 * The property the reports are read from. GSC_SITE_URL decides when it is set. Without it, the first
 * of this site's possible properties that the service account can read: Search Console files one
 * site as a domain or as an address, and only the owner knows which was verified.
 */
export async function gscSiteInUse(): Promise<string> {
  if ((process.env.GSC_SITE_URL ?? "").trim()) return gscSite();
  const sites = await remember("sites", 600, loadSites);
  // Google not answering is no reason to settle on the default for ten minutes.
  if (sites === null) cache.delete("sites");
  const readable = new Set((sites ?? []).filter((entry) => entry.siteUrl && entry.permissionLevel !== "siteUnverifiedUser").map((entry) => entry.siteUrl as string));
  return OWN_SITES.find((site) => readable.has(site)) ?? DEFAULT_SITE;
}

/** The site's own host, so its pages can be shown as paths. */
export function siteHost(site: string) {
  if (site.startsWith("sc-domain:")) return site.slice("sc-domain:".length);
  try {
    return new URL(site).host;
  } catch {
    return "";
  }
}

/**
 * What went wrong, so the panel can show the fix: the key is bad, the API is off, the account isn't a
 * user of the property, the property's name is wrong, Google's limit is used up, or something else.
 */
export type GscProblem = "key" | "api" | "access" | "site" | "busy" | "other";

/** An error whose message is safe and useful to show in the panel. */
export class GscError extends Error {
  kind: GscProblem;
  /** The service account's address. */
  email: string;
  /** The property that was asked for. */
  site: string;
  /** The properties the service account can read. */
  sites: string[];
  constructor(kind: GscProblem, message: string, detail: { email?: string; site?: string; sites?: string[] } = {}) {
    super(message);
    this.kind = kind;
    this.email = detail.email ?? "";
    this.site = detail.site ?? "";
    this.sites = detail.sites ?? [];
  }
}

type Account = { client_email: string; private_key: string };

function account(): Account {
  let parsed: Partial<Account> | null = null;
  try {
    parsed = JSON.parse(process.env.GA4_SERVICE_ACCOUNT ?? "");
  } catch {
    // Reported below, without echoing the key.
  }
  if (!parsed?.client_email || !parsed.private_key) {
    throw new GscError("key", "GA4_SERVICE_ACCOUNT isn't a valid key file. Paste the whole JSON file, from { to }.");
  }
  return parsed as Account;
}

let token: { value: string; expires: number } | null = null;
let asking: Promise<string> | null = null;

async function requestToken() {
  const { client_email, private_key } = account();
  const now = Math.floor(Date.now() / 1000);
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const unsigned = `${encode({ alg: "RS256", typ: "JWT" })}.${encode({
    iss: client_email,
    scope: "https://www.googleapis.com/auth/webmasters.readonly",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  })}`;
  let signature: string;
  try {
    signature = createSign("RSA-SHA256").update(unsigned).sign(private_key, "base64url");
  } catch {
    throw new GscError("key", "The private key in GA4_SERVICE_ACCOUNT is damaged. Paste the JSON file again, unedited.");
  }
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${signature}` }),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new GscError("key", "Google didn't accept the service account key. It may have been deleted; create a new one.");
  const body = (await res.json()) as { access_token: string; expires_in: number };
  token = { value: body.access_token, expires: Date.now() + (body.expires_in - 120) * 1000 };
  return token.value;
}

function accessToken() {
  if (token && token.expires > Date.now()) return Promise.resolve(token.value);
  // The reports start side by side; they share one request for a token.
  asking ??= requestToken().finally(() => {
    asking = null;
  });
  return asking;
}

export type SiteEntry = { siteUrl?: string; permissionLevel?: string };

/**
 * Turns a refusal from Google into the fix. Search Console answers 403 both when the account was
 * never added and when the property is named in the wrong form, so `sites` (what the account can
 * read; null when that couldn't be found out) is what tells the two apart.
 */
export function diagnose({ status, text, site, email, sites }: { status: number; text: string; site: string; email: string; sites: SiteEntry[] | null }): GscError {
  const readable = (sites ?? []).filter((entry) => entry.siteUrl && entry.permissionLevel !== "siteUnverifiedUser").map((entry) => entry.siteUrl as string);
  const detail = { email, site, sites: readable };
  if (/SERVICE_DISABLED|accessNotConfigured|has not been used in project/.test(text)) {
    return new GscError("api", "The Google Search Console API is off in your Google Cloud project. Enable it, wait a few minutes and reload.", detail);
  }
  if (status === 429 || /quotaExceeded|rateLimitExceeded|RESOURCE_EXHAUSTED/i.test(text)) {
    return new GscError("busy", "Search Console's request limit is used up for now. Try again in a few minutes.", detail);
  }
  if (status === 401) return new GscError("key", "Google didn't accept the service account key. It may have been deleted; create a new one.", detail);
  if (status === 403 || status === 404) {
    const bare = (value: string) => value.toLowerCase().replace(/\/$/, "");
    const entry = (sites ?? []).find((candidate) => bare(candidate.siteUrl ?? "") === bare(site));
    if (entry?.permissionLevel === "siteUnverifiedUser") {
      return new GscError("other", `${email} is listed on ${site}, but the property hasn't been verified in Search Console, so Google shows it nothing. Verify the property, then reload.`, detail);
    }
    if (entry) return new GscError("other", `Search Console refused this report (${status}), though ${email} can read ${site}. Try again in a few minutes.`, detail);
    if (readable.length > 0 || (sites === null && status === 404)) {
      return new GscError("site", `Search Console has no property called ${site} that ${email} can read.`, detail);
    }
    return new GscError("access", `Search Console refused access to ${site}. Add ${email} as a user of that property: Search Console, Settings, Users and permissions, Add user. Restricted is enough.`, detail);
  }
  return new GscError("other", `Search Console returned an error (${status}). Try again in a few minutes.`, detail);
}

/** The properties the service account can read; null when Google wouldn't say. */
async function loadSites(): Promise<SiteEntry[] | null> {
  try {
    const res = await fetch(`${API}/sites`, {
      headers: { Authorization: `Bearer ${await accessToken()}` },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return null;
    return ((await res.json()) as { siteEntry?: SiteEntry[] }).siteEntry ?? [];
  } catch {
    return null;
  }
}

async function call<T>(path: string, body?: object): Promise<T> {
  const asked = gscSiteAsked();
  if (!siteForm(asked)) throw new GscError("site", `GSC_SITE_URL is set to “${asked}”, which isn't how Search Console names a property.`, { site: asked });
  const site = await gscSiteInUse();
  const res = await fetch(`${API}/sites/${encodeURIComponent(site)}/${path}`, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${await accessToken()}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  if (res.ok) return (await res.json()) as T;
  const text = await res.text();
  console.error("[gsc]", path, res.status, text.slice(0, 500));
  const refused = res.status === 403 || res.status === 404;
  throw diagnose({ status: res.status, text, site, email: account().client_email, sites: refused ? await remember("sites", 60, loadSites) : null });
}

export type Metrics = { clicks: number; impressions: number; ctr: number; position: number };
export type Row = Metrics & { name: string };
type ApiRow = { keys?: string[]; clicks?: number; impressions?: number; ctr?: number; position?: number };
export type ApiReport = { rows?: ApiRow[] };

const figure = (value: unknown) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

/** A report's rows as plain figures. Google leaves `rows` out altogether when there is nothing to report. */
export function readRows(report: ApiReport | null | undefined): (Metrics & { keys: string[] })[] {
  return (report?.rows ?? []).map((row) => {
    const clicks = figure(row.clicks);
    const impressions = figure(row.impressions);
    // The rate is taken from the counts, and a row nobody saw has no position.
    return { keys: row.keys ?? [], clicks, impressions, ctr: impressions > 0 ? clicks / impressions : 0, position: impressions > 0 ? figure(row.position) : 0 };
  });
}

const named = (report: ApiReport | null | undefined): Row[] =>
  readRows(report)
    .filter((row) => row.keys[0])
    .map(({ keys, ...figures }) => ({ name: keys[0], ...figures }));

/** Adds rows up: clicks and impressions are summed, the rate comes from the sums, and position is averaged by impressions. */
export function total(rows: Metrics[]): Metrics {
  let clicks = 0;
  let impressions = 0;
  let weighted = 0;
  for (const row of rows) {
    clicks += row.clicks;
    impressions += row.impressions;
    weighted += row.position * row.impressions;
  }
  return { clicks, impressions, ctr: impressions > 0 ? clicks / impressions : 0, position: impressions > 0 ? weighted / impressions : 0 };
}

/** Most clicked first; then most seen; then highest placed. */
const byWeight = (a: Metrics, b: Metrics) => b.clicks - a.clicks || b.impressions - a.impressions || a.position - b.position;

export type Span = { start: string; end: string };
export type Windows = { now: Span; before: Span };

/** The 28 settled days and the 28 before them, as Search Console's own dates (Pacific time). */
export function windows(today: Date = new Date(), days: number = SEARCH_DAYS, settle: number = SETTLE_DAYS): Windows {
  const pacific = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).format(today);
  const back = (n: number) => {
    const date = new Date(`${pacific}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() - n);
    return date.toISOString().slice(0, 10);
  };
  return { now: { start: back(settle + days - 1), end: back(settle) }, before: { start: back(settle + days * 2 - 1), end: back(settle + days) } };
}

export type Day = { date: string; clicks: number; impressions: number };
export type Totals = { span: Windows; now: Metrics; before: Metrics; days: Day[] };

/** The headline figures for both periods and the day-by-day line, from one report by date across both. */
export function readTotals(report: ApiReport | null | undefined, span: Windows): Totals {
  const rows = named(report);
  const within = ({ start, end }: Span) => rows.filter((row) => row.name >= start && row.name <= end);
  // Days nobody saw the site are missing from the report, so fill them in.
  const byDay = new Map(rows.map((row) => [row.name, row]));
  const days: Day[] = [];
  for (const date = new Date(`${span.now.start}T00:00:00Z`); days.length < 400; date.setUTCDate(date.getUTCDate() + 1)) {
    const iso = date.toISOString().slice(0, 10);
    if (iso > span.now.end) break;
    days.push({ date: iso, clicks: byDay.get(iso)?.clicks ?? 0, impressions: byDay.get(iso)?.impressions ?? 0 });
  }
  return { span, now: total(within(span.now)), before: total(within(span.before)), days };
}

/** Searches that are for the owner by name. Matched with spaces and punctuation taken out, so "hitarth-desai" and "hitarthdesai.com" count. */
export const BRAND_TERMS = ["hitarth", "hitarth desai", "hitarthbuilds"];
const squash = (text: string) =>
  text
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
const BRAND = BRAND_TERMS.map(squash);
export const isBrand = (query: string) => {
  const q = squash(query);
  return BRAND.some((term) => q.includes(term));
};

/** Searches for the owner's name against every other search. */
export function brandSplit(rows: Row[]) {
  return { brand: total(rows.filter((row) => isBrand(row.name))), other: total(rows.filter((row) => !isBrand(row.name))) };
}

/**
 * Roughly the share of searchers who click the result at each place on page one. A rule of thumb from
 * published click-through studies, not this site's own figure; it only ranks what is worth doing first.
 */
const TYPICAL = [0.28, 0.15, 0.1, 0.07, 0.05, 0.04, 0.03, 0.025, 0.02, 0.018];
export function typicalCtr(position: number) {
  if (!(position >= 1)) return 0;
  if (position > 20) return 0.003;
  if (position > 10) return 0.01;
  const above = Math.min(9, Math.floor(position));
  const part = position - above;
  return TYPICAL[above - 1] * (1 - part) + TYPICAL[above] * part;
}

/** Fewer impressions than this in 28 days says too little to act on. */
export const MIN_IMPRESSIONS = 20;
const PAGE_ONE = 10.5;
const PAGE_TWO = 20.5;
const NEAR_TOP = 5;

/** What to do: rewrite the title and description, lift it off page two, or move it up page one. */
export type Fix = "snippet" | "page-two" | "climb";
export type Opportunity = Row & {
  of: "query" | "page";
  fix: Fix;
  /** Clicks it could add in the period, at the impressions it has now. */
  worth: number;
  /** For a search, the page Google shows most for it; empty when that isn't known. */
  page: string;
  advice: string;
};

/** A page's address as it is thought of: the path, with the host kept only when it isn't the site's own. */
export function pageLabel(url: string, host: string) {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return url;
  }
  const path = `${parsed.pathname}${parsed.search}${parsed.hash}`;
  if (parsed.host !== host && parsed.host !== `www.${host}`) return `${parsed.host}${path}`;
  return path === "/" ? "Home" : path;
}

function advise(of: Opportunity["of"], fix: Fix, page: string, host: string) {
  const label = page ? pageLabel(page, host) : "";
  const it = of === "page" ? "this page" : label === "Home" ? "your home page" : label || "the page that shows for it";
  // A search is about one thing; a page ranks for many, so its figures are an average over them.
  const [here, onThis, ranks] = of === "page" ? ["", "", "mostly ranks"] : [" for this", " on this", "ranks"];
  if (fix === "snippet") return `Rewrite the title and description of ${it}: it is already on page one${here}, and people read past it.`;
  if (fix === "page-two") return `Give ${it} more depth${onThis} and link to it from your other pages: it ${ranks} on page two, where few people look.`;
  return `Add a fuller answer to ${it} and link to it from related pages: it is on page one${here}, but below the results that take most of the clicks.`;
}

/** Which fix a row calls for, and the click-through rate it could reach; null when it is doing as well as its place allows. */
function planFor({ position, ctr }: Metrics): { fix: Fix; goal: number } | null {
  const usual = typicalCtr(position);
  if (position <= PAGE_ONE && ctr < usual / 2) return { fix: "snippet", goal: usual };
  if (position > PAGE_ONE && position <= PAGE_TWO) return { fix: "page-two", goal: typicalCtr(NEAR_TOP) };
  if (position > NEAR_TOP && position <= PAGE_ONE) return { fix: "climb", goal: typicalCtr(3) };
  return null;
}

/**
 * Searches or pages that are seen but not clicked, ranked by the clicks a fix could add: clicked less
 * than half as often as is usual for the position (the title and description are at fault), on page
 * two (needs depth and links to reach page one), or low on page one (needs the same to reach the top three).
 */
export function findOpportunities(rows: (Row & { page?: string })[], of: Opportunity["of"], host: string, limit = 6): Opportunity[] {
  const found: Opportunity[] = [];
  for (const row of rows) {
    if (row.impressions < MIN_IMPRESSIONS || !(row.position >= 1)) continue;
    const plan = planFor(row);
    if (!plan) continue;
    const { fix, goal } = plan;
    const worth = row.impressions * (goal - row.ctr);
    if (worth < 1) continue;
    const page = of === "page" ? row.name : (row.page ?? "");
    found.push({ name: row.name, clicks: row.clicks, impressions: row.impressions, ctr: row.ctr, position: row.position, of, fix, worth, page, advice: advise(of, fix, page, host) });
  }
  return found.sort((a, b) => b.worth - a.worth).slice(0, limit);
}

export type Versus = { now: Metrics; before: Metrics };
export type Queries = {
  span: Windows;
  /** How many different searches Google listed in the period. */
  listed: number;
  top: (Row & { brand: boolean; was: number; page: string })[];
  brand: Versus;
  other: Versus;
  /** Clicks and impressions Google counts but ties to no search, to keep rare searches private; null when the totals couldn't be read. */
  hidden: { clicks: number; impressions: number } | null;
  opportunities: Opportunity[];
};

/** The searches the site was found for: the top of the list, the owner's name against the rest, and what is worth chasing. */
export function readQueries(input: { now: ApiReport | null; before: ApiReport | null; pairs: ApiReport | null; totals: Metrics | null; span: Windows; host: string; limit?: number }): Queries {
  const rows = named(input.now);
  const earlier = named(input.before);
  const was = new Map(earlier.map((row) => [row.name, row.position]));
  // The page Google shows most for each search.
  const shown = new Map<string, { url: string; impressions: number }>();
  for (const row of readRows(input.pairs)) {
    const [query, url] = row.keys;
    if (!query || !url) continue;
    const best = shown.get(query);
    if (!best || row.impressions > best.impressions) shown.set(query, { url, impressions: row.impressions });
  }
  const withPage = rows.map((row) => ({ ...row, page: shown.get(row.name)?.url ?? "" }));
  const current = brandSplit(rows);
  const previous = brandSplit(earlier);
  const listed = total(rows);
  return {
    span: input.span,
    listed: rows.length,
    top: withPage
      .toSorted(byWeight)
      .slice(0, input.limit ?? 20)
      .map((row) => ({ ...row, brand: isBrand(row.name), was: was.get(row.name) ?? 0 })),
    brand: { now: current.brand, before: previous.brand },
    other: { now: current.other, before: previous.other },
    hidden: input.totals && { clicks: Math.max(0, input.totals.clicks - listed.clicks), impressions: Math.max(0, input.totals.impressions - listed.impressions) },
    opportunities: findOpportunities(withPage, "query", input.host),
  };
}

export type Pages = { top: Row[]; opportunities: Opportunity[] };

/** The pages Google showed, and the ones worth improving. Each row's name is the page's full address. */
export function readPages(report: ApiReport | null | undefined, host: string, limit = 15): Pages {
  const rows = named(report);
  return { top: rows.toSorted(byWeight).slice(0, limit), opportunities: findOpportunities(rows, "page", host) };
}

/** Search Console's three-letter country codes, each followed by the two-letter code the runtime has names for. */
const COUNTRIES =
  "afgAF alaAX albAL dzaDZ asmAS andAD agoAO aiaAI ataAQ atgAG argAR armAM abwAW ausAU autAT azeAZ bhsBS bhrBH bgdBD brbBB blrBY belBE blzBZ benBJ bmuBM btnBT bolBO besBQ bihBA bwaBW bvtBV braBR iotIO brnBN bgrBG bfaBF bdiBI cpvCV khmKH cmrCM canCA cymKY cafCF tcdTD chlCL chnCN cxrCX cckCC colCO comKM cogCG codCD cokCK criCR civCI hrvHR cubCU cuwCW cypCY czeCZ dnkDK djiDJ dmaDM domDO ecuEC egyEG slvSV gnqGQ eriER estEE swzSZ ethET flkFK froFO fjiFJ finFI fraFR gufGF pyfPF atfTF gabGA gmbGM geoGE deuDE ghaGH gibGI grcGR grlGL grdGD glpGP gumGU gtmGT ggyGG ginGN gnbGW guyGY htiHT hmdHM vatVA hndHN hkgHK hunHU islIS indIN idnID irnIR irqIQ irlIE imnIM isrIL itaIT jamJM jpnJP jeyJE jorJO kazKZ kenKE kirKI prkKP korKR kwtKW kgzKG laoLA lvaLV lbnLB lsoLS lbrLR lbyLY lieLI ltuLT luxLU macMO mdgMG mwiMW mysMY mdvMV mliML mltMT mhlMH mtqMQ mrtMR musMU mytYT mexMX fsmFM mdaMD mcoMC mngMN mneME msrMS marMA mozMZ mmrMM namNA nruNR nplNP nldNL nclNC nzlNZ nicNI nerNE ngaNG niuNU nfkNF mkdMK mnpMP norNO omnOM pakPK plwPW psePS panPA pngPG pryPY perPE phlPH pcnPN polPL prtPT priPR qatQA reuRE rouRO rusRU rwaRW blmBL shnSH knaKN lcaLC mafMF spmPM vctVC wsmWS smrSM stpST sauSA senSN srbRS sycSC sleSL sgpSG sxmSX svkSK svnSI slbSB somSO zafZA sgsGS ssdSS espES lkaLK sdnSD surSR sjmSJ sweSE cheCH syrSY twnTW tjkTJ tzaTZ thaTH tlsTL tgoTG tklTK tonTO ttoTT tunTN turTR tkmTM tcaTC tuvTV ugaUG ukrUA areAE gbrGB usaUS umiUM uryUY uzbUZ vutVU venVE vnmVN vgbVG virVI wlfWF eshEH yemYE zmbZM zweZW xkkXK";
const REGION = new Map(COUNTRIES.split(" ").map((pair) => [pair.slice(0, 3), pair.slice(3)]));
let regionNames: Intl.DisplayNames | null | undefined;

/** A country's name from Search Console's code ("ind", "usa"); "zzz" is how it marks a place it couldn't tell. */
export function countryName(code: string) {
  const key = code.toLowerCase();
  if (!key || key === "zzz") return "Unknown place";
  const region = REGION.get(key);
  if (regionNames === undefined) {
    try {
      regionNames = new Intl.DisplayNames(["en"], { type: "region" });
    } catch {
      regionNames = null;
    }
  }
  return (region && regionNames?.of(region)) || key.toUpperCase();
}

const DEVICES: Record<string, string> = { DESKTOP: "Computer", MOBILE: "Phone", TABLET: "Tablet" };

export type Places = {
  span: Windows;
  /** Every known country but India. */
  abroad: Versus;
  india: Versus;
  /** Searches Google couldn't place. */
  unknown: Metrics;
  countries: Row[];
  devices: Row[];
};

/** Where the searchers are: India against everywhere else, the countries, and what they searched on. */
export function readPlaces(input: { now: ApiReport | null; before: ApiReport | null; devices: ApiReport | null; span: Windows; limit?: number }): Places {
  const split = (report: ApiReport | null) => {
    const rows = named(report).map((row) => ({ ...row, name: row.name.toLowerCase() }));
    const placed = rows.filter((row) => row.name !== "zzz");
    return { rows, india: total(placed.filter((row) => row.name === "ind")), abroad: total(placed.filter((row) => row.name !== "ind")), unknown: total(rows.filter((row) => row.name === "zzz")) };
  };
  const now = split(input.now);
  const before = split(input.before);
  return {
    span: input.span,
    abroad: { now: now.abroad, before: before.abroad },
    india: { now: now.india, before: before.india },
    unknown: now.unknown,
    countries: now.rows
      .toSorted(byWeight)
      .slice(0, input.limit ?? 12)
      .map((row) => ({ ...row, name: countryName(row.name) })),
    devices: named(input.devices)
      .toSorted(byWeight)
      .map((row) => ({ ...row, name: DEVICES[row.name.toUpperCase()] ?? row.name })),
  };
}

type ApiSitemap = {
  path?: string;
  lastSubmitted?: string;
  lastDownloaded?: string;
  isPending?: boolean;
  isSitemapsIndex?: boolean;
  warnings?: string | number;
  errors?: string | number;
  contents?: { type?: string; submitted?: string | number }[];
};
export type Sitemap = {
  path: string;
  /** When it was last handed to Google, and when Google last fetched it; empty when it hasn't. */
  submitted: string;
  read: string;
  /** Addresses it lists. */
  urls: number;
  errors: number;
  warnings: number;
  state: "errors" | "waiting" | "warnings" | "read";
};

/** The sitemaps handed to Google: whether it has fetched each, when, and what it found wrong. Those with errors come first. */
export function readSitemaps(body: { sitemap?: ApiSitemap[] } | null | undefined): Sitemap[] {
  const order = { errors: 0, waiting: 1, warnings: 2, read: 3 };
  return (body?.sitemap ?? [])
    .filter((map) => map.path)
    .map((map): Sitemap => {
      const errors = figure(map.errors);
      const warnings = figure(map.warnings);
      const read = map.lastDownloaded ?? "";
      return {
        path: map.path as string,
        submitted: map.lastSubmitted ?? "",
        read,
        urls: (map.contents ?? []).reduce((sum, part) => sum + figure(part.submitted), 0),
        errors,
        warnings,
        state: errors > 0 ? "errors" : map.isPending || !read ? "waiting" : warnings > 0 ? "warnings" : "read",
      };
    })
    .sort((a, b) => order[a.state] - order[b.state] || a.path.localeCompare(b.path));
}

const ask = (span: Span, dimensions: string[], rowLimit: number) =>
  call<ApiReport>("searchAnalytics/query", { startDate: span.start, endDate: span.end, dimensions, type: "web", dataState: "final", rowLimit });

async function loadTotals(): Promise<Totals> {
  const span = windows();
  return readTotals(await ask({ start: span.before.start, end: span.now.end }, ["date"], SEARCH_DAYS * 2 + 10), span);
}

async function loadQueries(): Promise<Queries> {
  const span = windows();
  const [now, before, pairs, totals] = await Promise.all([
    ask(span.now, ["query"], MANY),
    ask(span.before, ["query"], MANY),
    // Which page shows for each search is a help, not a need: the list stands without it.
    ask(span.now, ["query", "page"], MANY).catch(() => null),
    getSearchTotals().then(
      (all) => all.now,
      () => null,
    ),
  ]);
  return readQueries({ now, before, pairs, totals, span, host: siteHost(await gscSiteInUse()) });
}

async function loadPages(): Promise<Pages> {
  return readPages(await ask(windows().now, ["page"], 1000), siteHost(await gscSiteInUse()));
}

async function loadPlaces(): Promise<Places> {
  const span = windows();
  const [now, before, devices] = await Promise.all([ask(span.now, ["country"], 300), ask(span.before, ["country"], 300), ask(span.now, ["device"], 10)]);
  return readPlaces({ now, before, devices, span });
}

async function loadSitemaps(): Promise<Sitemap[]> {
  return readSitemaps(await call<{ sitemap?: ApiSitemap[] }>("sitemaps"));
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

// Search Console adds one day a day, so half an hour loses nothing.
export const getSearchTotals = () => remember("totals", 1800, loadTotals);
export const getSearchQueries = () => remember("queries", 1800, loadQueries);
export const getSearchPages = () => remember("pages", 1800, loadPages);
export const getSearchPlaces = () => remember("places", 1800, loadPlaces);
export const getSitemaps = () => remember("sitemaps", 1800, loadSitemaps);
