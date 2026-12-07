/** A job post as it comes in from any source, before scoring. */
export type RawLead = {
  source: "hn" | "remoteok" | "remotive" | "wwr" | "jobicy";
  sourceId: string;
  company: string;
  role?: string;
  location?: string;
  url?: string;
  companyUrl?: string;
  description: string;
  postedAt?: Date;
};

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", "#x27": "'", "#x2F": "/", "#39": "'" };

/** Turns post HTML into plain text, keeping link targets and paragraph breaks. */
export function htmlToText(html: string) {
  return html
    .replace(/<a\s[^>]*href="([^"]+)"[^>]*>(.*?)<\/a>/gis, (_, href: string, label: string) => {
      const text = label.replace(/<[^>]+>/g, "");
      return text.includes(href.replace(/&#x2F;/g, "/").slice(0, 20)) ? text : `${text} (${href})`;
    })
    .replace(/<(br|\/p|p|\/li|\/div|\/h\d)[^>]*>/gi, "\n")
    .replace(/<li[^>]*>/gi, "\n• ")
    .replace(/<[^>]+>/g, "")
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, code: string) => {
      if (ENTITIES[code]) return ENTITIES[code];
      if (code.startsWith("#x")) return String.fromCodePoint(parseInt(code.slice(2), 16));
      if (code.startsWith("#")) return String.fromCodePoint(parseInt(code.slice(1), 10));
      return m;
    })
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n\n")
    .trim();
}

const EMAIL = /[a-z0-9][a-z0-9._%+-]*@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/gi;
const JUNK = /(noreply|no-reply|donotreply|example\.|sentry|wixpress|@\dx\.|\.png$|\.jpe?g$|\.gif$|\.svg$|\.webp$|privacy@|abuse@|legal@|security@|gdpr@|dpo@)/i;

/** Email addresses in free text, including "name [at] company [dot] com" style spellings. */
export function extractEmails(text: string) {
  const unmasked = text
    .replace(/\s*[[(<{]\s*at\s*[\])>}]\s*/gi, "@")
    .replace(/\s*[[(<{]\s*dot\s*[\])>}]\s*/gi, ".")
    .replace(/(\w)\s+at\s+([\w-]+)\s+dot\s+(\w{2,})\b/gi, "$1@$2.$3")
    .replace(/(\w)\s+at\s+([\w-]+\.\w{2,})\b/gi, (m, a: string, b: string) => (/\.(com|io|ai|co|dev|org|net|app|tech|so|xyz|eu|uk|de|fr)$/i.test(b) ? `${a}@${b}` : m));
  const found = new Set<string>();
  for (const match of unmasked.match(EMAIL) ?? []) {
    const email = match.toLowerCase().replace(/[.,;:]+$/, "");
    if (!JUNK.test(email)) found.add(email);
  }
  return [...found];
}

/** Registrable-ish host of a URL ("https://www.acme.io/jobs" → "acme.io"). */
export function domainOf(url: string | undefined | null) {
  if (!url) return null;
  try {
    return new URL(url.startsWith("http") ? url : `https://${url}`).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return null;
  }
}

/** Job boards, applicant-tracking, news and big-platform hosts: a link there isn't the company's own site. */
const NOT_COMPANY = /(^|\.)(ycombinator\.com|greenhouse\.io|lever\.co|ashbyhq\.com|workable\.com|bamboohr\.com|smartrecruiters\.com|recruitee\.com|breezy\.hr|jobvite\.com|myworkdayjobs\.com|workday\.com|teamtailor\.com|deel\.com|rippling\.com|gem\.com|dover\.com|workatastartup\.com|wellfound\.com|angel\.co|linkedin\.com|github\.com|gitlab\.com|notion\.site|notion\.so|google\.com|goo\.gl|forms\.gle|typeform\.com|tally\.so|airtable\.com|remoteok\.com|remotive\.com|weworkremotely\.com|indeed\.com|glassdoor\.com|builtin\.com|levels\.fyi|crunchbase\.com|bit\.ly|calendly\.com|cal\.com|twitter\.com|x\.com|youtube\.com|youtu\.be|medium\.com|substack\.com|techcrunch\.com|bloomberg\.com|reuters\.com|forbes\.com|nytimes\.com|wsj\.com|mercurynews\.com|businesswire\.com|prnewswire\.com|wikipedia\.org|apple\.com|microsoft\.com|amazon\.com|amazonaws\.com|cloudfront\.net|imgix\.net|googleusercontent\.com|gstatic\.com|wp\.com|cdn\.[a-z.]+)$/i;

export function isCompanyDomain(domain: string | null | undefined): domain is string {
  return !!domain && !NOT_COMPANY.test(domain) && !/^(jobs|careers|apply|boards|job-boards)\./.test(domain) && !/(\.jobs|careers\.[a-z]+)$/.test(domain);
}

/** The name part of a domain ("benefits.everpuredata.com" → "everpuredata", "acme.co.uk" → "acme"). */
function siteLabel(domain: string) {
  const parts = domain.split(".");
  const i = parts.length >= 3 && /^(co|com|org|net|ac|gov)$/.test(parts[parts.length - 2]) ? parts.length - 3 : parts.length - 2;
  return (parts[Math.max(0, i)] ?? "").replace(/-/g, "");
}

/** True when a domain plausibly belongs to the company ("Via Agentic" ↔ via-agentic.io). */
export function domainMatchesCompany(domain: string, company: string) {
  const label = siteLabel(domain);
  if (label.length < 3) return false;
  const plain = company.toLowerCase().replace(/\(.*?\)/g, "");
  const joined = plain.replace(/[^a-z0-9]/g, "");
  if (joined.includes(label) || (joined.length >= 4 && label.includes(joined))) return true;
  const tokens = plain
    .replace(/\b(inc|llc|ltd|limited|gmbh|corp|corporation|company|labs?|technologies|technology|tech|hq|group|software|systems|the)\b/g, "")
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 4);
  return tokens.some((t) => label.includes(t));
}

/**
 * The company's own website from the links in a post: a link in the header line counts (HN posts
 * open with "Company (url) | Role | Location"), anywhere else it has to look like the company's name.
 */
export function pickCompanyUrl(text: string, company: string, extra: (string | undefined)[] = [], trustHeader = false) {
  const links = (s: string) => (s.match(/https?:\/\/[^\s)<>"']+/g) ?? []).map((u) => u.replace(/[.,;:]+$/, ""));
  const header = trustHeader ? links(text.split("\n")[0]).find((u) => isCompanyDomain(domainOf(u))) : undefined;
  if (header) return header;
  return [...extra.filter((u): u is string => !!u), ...links(text)].find((u) => {
    const domain = domainOf(u);
    return isCompanyDomain(domain) && domainMatchesCompany(domain, company);
  });
}

const INDIA = /\b(india|indian|bengaluru|bangalore|mumbai|new delhi|delhi|ncr|gurgaon|gurugram|noida|hyderabad|pune|chennai|kolkata|ahmedabad|surat|jaipur|kochi|chandigarh|indore|ist timezone)\b/i;
const ELSEWHERE = /\b(us|usa|united states|canada|uk|united kingdom|europe|eu|emea|germany|france|netherlands|spain|portugal|ireland|poland|sweden|denmark|norway|finland|switzerland|austria|italy|israel|australia|new zealand|singapore|japan|latam|brazil|mexico|uae|dubai|worldwide|anywhere|global|americas|apac|nyc|new york|san francisco|sf|london|berlin|amsterdam|toronto)\b/i;

/** True when everything points at the company being based in an excluded country. */
export function looksExcluded(lead: { location?: string | null; companyUrl?: string | null; domain?: string | null }, countries: string[]) {
  const domain = lead.domain ?? domainOf(lead.companyUrl);
  const india = countries.some((c) => /^india$/i.test(c.trim()));
  if (india && domain && /\.(in|co\.in)$/.test(domain)) return true;
  const location = lead.location ?? "";
  for (const country of countries) {
    const pattern = /^india$/i.test(country.trim()) ? INDIA : new RegExp(`\\b${country.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
    if (pattern.test(location) && !ELSEWHERE.test(location.replace(pattern, ""))) return true;
  }
  return false;
}

const keywordPattern = (keyword: string) => {
  const word = keyword.trim();
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9])${escaped}s?([^a-z0-9]|$)`, word.length <= 3 ? "" : "i");
};

/** How many different keywords appear (short ones like "AI" are matched case-sensitively). */
export function keywordHits(text: string, keywords: string[]) {
  return keywords.filter((k) => k.trim() && keywordPattern(k).test(text)).length;
}

export function matchesKeywords(text: string, keywords: string[]) {
  return keywordHits(text, keywords) > 0;
}

const TECH_ROLE = /engineer|developer|\bdev\b|scientist|architect|\bml\b|\bai\b|machine learning|\bdata\b|\bllm|nlp|devops|mlops|platform|back-?end|front-?end|full[- ]?stack|software|\bweb\b|website|landing page|\bmobile\b|\bios\b|android|\bapps?\b|react|next\.?js|node|typescript|javascript|flutter|swift|kotlin|shopify|wordpress|webflow|\bsaas\b|\bmvp\b|python|founding|\bcto\b|tech(nical)? lead|research|programmer|\bswe\b|\bsre\b|automation|integration|freelan|contract/i;
/** Roles called "designer" that are really about building a site, which is work Hitarth takes on. */
const WEB_BUILD_ROLE = /web(site)? (designer|developer)|webflow|wordpress|shopify|framer|landing page/i;
const NOT_TECH_ROLE = /designer|recruit|talent|sales|account (executive|manager)|marketing|product manager|product owner|project manager|program manager|customer|support|success|compliance|legal|counsel|finance|accountant|\bhr\b|people (ops|partner)|writer|copywriter|content|social media|community|operations (manager|lead)|executive assistant|business development|\bbdr\b|\bsdr\b|trainer|training specialist|teacher|tutor|annotat|consultant, business/i;

/** Engineering and data roles only: designers, sales and support posts that mention AI don't count. */
export function isTechRole(title: string | undefined | null) {
  if (!title) return false;
  if (WEB_BUILD_ROLE.test(title)) return true;
  return TECH_ROLE.test(title) && !NOT_TECH_ROLE.test(title);
}

/**
 * The cheap filter before the AI sees a post: a building role (web, app, SaaS, AI, data), with a
 * keyword in the title or several different keywords in the description.
 */
export function looksRelevant(title: string | undefined | null, text: string, keywords: string[], minHits = 3) {
  if (title && !isTechRole(title)) return false;
  return (title ? keywordHits(title, keywords) > 0 : false) || keywordHits(text, keywords) >= minHits;
}

/** Drops brackets left unbalanced by link-stripping ("Taskade)") and trailing separators. */
export function cleanCompany(name: string) {
  let depth = 0;
  let out = "";
  for (const c of name) {
    if (c === "(") depth++;
    else if (c === ")") {
      if (!depth) continue;
      depth--;
    }
    out += c;
  }
  if (depth) out = out.replace(/\s*\([^()]*$/, "");
  return out.replace(/\s+/g, " ").replace(/[\s:;,|\-–—]+$/, "").trim();
}
