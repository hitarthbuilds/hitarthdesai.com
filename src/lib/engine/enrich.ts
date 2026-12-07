import "server-only";
import { domainOf, extractEmails, htmlToText, isCompanyDomain } from "./text";

/**
 * Looks for contact addresses a company publishes on its own website: the home page and the usual
 * contact, about and careers pages. Only addresses on the company's own domain count, and they are
 * ranked so a founder or general inbox comes before jobs@ or support@.
 */
const UA = "Mozilla/5.0 (compatible; hitarthdesai-leads/1.0; +https://hitarthdesai.com)";
const PAGES = ["", "/contact", "/about", "/careers", "/jobs", "/team"];

/** Webmail and generic providers: an address there doesn't identify the company's domain. */
export const FREE_MAIL = /@(gmail|googlemail|yahoo|hotmail|outlook|live|icloud|me|proton|protonmail|aol|gmx|zoho|yandex|hey|fastmail|mail)\.\w+$/i;

async function page(url: string) {
  try {
    const res = await fetch(url, {
      headers: { "user-agent": UA, accept: "text/html" },
      signal: AbortSignal.timeout(8_000),
      redirect: "follow",
      cache: "no-store",
    });
    if (!res.ok || !(res.headers.get("content-type") ?? "").includes("html")) return "";
    return (await res.text()).slice(0, 600_000);
  } catch {
    return "";
  }
}

/** True when an address belongs to the domain or one of its subdomains (mail.acme.io → acme.io). */
export function sameDomain(email: string, domain: string) {
  const host = email.split("@")[1]?.toLowerCase() ?? "";
  const base = domain.toLowerCase();
  return host === base || host.endsWith(`.${base}`) || base.endsWith(`.${host}`);
}

const RANK: [RegExp, number][] = [
  [/^(founders?|ceo|cto|hello|hi|hey|team|contact|talk|partnerships?|business|info)@/, 0],
  [/^(jobs|careers|hiring|recruiting|talent|work|join)@/, 2],
  [/^(support|help|sales|billing|press|media|marketing|admin|office|hr)@/, 3],
];

/** Lower is better: generic inboxes, then (probably) a person's own address, then jobs@, then support@. */
export function rankEmail(email: string) {
  const local = email.toLowerCase();
  for (const [pattern, rank] of RANK) if (pattern.test(local)) return rank;
  return 1;
}

/** Same-domain addresses published on the company's site, best first. */
export async function scrapeSiteEmails(companyUrl: string | null | undefined) {
  const domain = domainOf(companyUrl);
  if (!domain || !isCompanyDomain(domain)) return [];
  const origin = `https://${domain}`;
  const htmls = await Promise.all(PAGES.map((path) => page(`${origin}${path}`)));
  const found = new Set<string>();
  for (const html of htmls) {
    if (!html) continue;
    const mailtos = [...html.matchAll(/mailto:([^"'?>\s]+)/gi)].map((m) => decodeURIComponent(m[1]));
    for (const email of [...mailtos.flatMap(extractEmails), ...extractEmails(htmlToText(html))]) {
      if (sameDomain(email, domain)) found.add(email);
    }
  }
  return [...found].sort((a, b) => rankEmail(a) - rankEmail(b)).slice(0, 8);
}

/** Checks that an address really appears on the page Claude said it came from. */
export async function pageMentions(url: string | null, email: string) {
  if (!url || !/^https?:\/\//.test(url)) return false;
  const html = await page(url);
  if (!html) return false;
  const lower = email.toLowerCase();
  return html.toLowerCase().includes(lower) || extractEmails(htmlToText(html)).includes(lower);
}
