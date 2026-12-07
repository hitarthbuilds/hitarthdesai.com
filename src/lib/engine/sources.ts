import "server-only";
import { domainOf, extractEmails, htmlToText, isCompanyDomain, keywordHits, looksRelevant, pickCompanyUrl, type RawLead } from "./text";

/**
 * Free sources of companies that are hiring developers right now: websites, SaaS and web apps,
 * mobile apps, and AI. Each one is a public
 * API or feed meant for this kind of reuse; Remotive asks for no more than four calls a day, and
 * the engine fetches every source twice a day.
 */
const UA = "Mozilla/5.0 (compatible; hitarthdesai-leads/1.0; +https://hitarthdesai.com)";

async function get(url: string) {
  const res = await fetch(url, { headers: { "user-agent": UA, accept: "*/*" }, signal: AbortSignal.timeout(25_000), cache: "no-store" });
  if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
  return res;
}

const clip = (s: string, n = 8000) => (s.length > n ? `${s.slice(0, n)}…` : s);

/**
 * Hacker News: the newest monthly "Who is hiring?" thread (one lead per top-level comment) and the
 * "Freelancer? Seeking freelancer?" thread, where only "SEEKING FREELANCER" posts count.
 */
async function hackerNews(keywords: string[]): Promise<RawLead[]> {
  type Hit = { objectID: string; title: string };
  type Item = { id: number; text: string | null; created_at: string; children?: Item[] };
  const search = (await (await get("https://hn.algolia.com/api/v1/search_by_date?tags=story,author_whoishiring&hitsPerPage=12")).json()) as { hits: Hit[] };
  const hiring = search.hits.find((h) => /who is hiring/i.test(h.title));
  const freelance = search.hits.find((h) => /seeking freelancer/i.test(h.title));
  const thread = async (hit: Hit | undefined) =>
    hit ? ((await (await get(`https://hn.algolia.com/api/v1/items/${hit.objectID}`)).json()) as Item).children ?? [] : [];

  const leads: RawLead[] = [];
  for (const post of await thread(hiring)) {
    if (!post.text) continue;
    const text = htmlToText(post.text);
    const header = text.split("\n")[0];
    if (keywordHits(header, keywords) === 0 && keywordHits(text, keywords) < 2) continue;
    const parts = header.split("|").map((p) => p.trim()).filter(Boolean);
    if (parts.length < 2) continue;
    const company = parts[0].replace(/\s*\(https?:[^)]*\)/, "").replace(/https?:\/\/\S+/, "").trim();
    if (!company || company.length > 80) continue;
    const role = parts.slice(1).find((p) => /engineer|developer|scientist|architect|lead|founding|cto|head of|ml|ai|data|front-?end|full[- ]?stack|web|mobile|ios|android|software|designer|freelanc|contract/i.test(p));
    leads.push({
      source: "hn",
      sourceId: String(post.id),
      company,
      role,
      location: parts.slice(1).filter((p) => p !== role).join(" | ").slice(0, 300) || undefined,
      url: `https://news.ycombinator.com/item?id=${post.id}`,
      companyUrl: pickCompanyUrl(text, company, [], true),
      description: clip(text),
      postedAt: new Date(post.created_at),
    });
  }

  // Freelance gigs rarely follow a format, so the company is whatever its email or link says.
  for (const post of await thread(freelance)) {
    if (!post.text) continue;
    const text = htmlToText(post.text);
    if (!/^\s*seeking freelancer/i.test(text) || keywordHits(text, keywords) === 0) continue;
    const companyUrl = (text.match(/https?:\/\/[^\s)<>"']+/g) ?? []).find((u) => isCompanyDomain(domainOf(u)));
    const emailDomain = extractEmails(text).map((e) => e.split("@")[1]).find((d) => isCompanyDomain(d) && !/^(gmail|googlemail|yahoo|hotmail|outlook|icloud|proton|protonmail)\./.test(d));
    const domain = domainOf(companyUrl) ?? emailDomain;
    const firstLine = text.split("\n")[0].replace(/^\s*seeking freelancer\s*[|:\-–]?\s*/i, "");
    leads.push({
      source: "hn",
      sourceId: String(post.id),
      company: domain ?? `HN freelance post ${post.id}`,
      role: "Freelance / contract",
      location: firstLine.slice(0, 300) || undefined,
      url: `https://news.ycombinator.com/item?id=${post.id}`,
      companyUrl: companyUrl ?? (domain ? `https://${domain}` : undefined),
      description: clip(text),
      postedAt: new Date(post.created_at),
    });
  }
  return leads;
}

/** RemoteOK's public JSON feed (the first entry is their legal notice). */
async function remoteOk(keywords: string[]): Promise<RawLead[]> {
  type Job = { id?: string | number; company?: string; position?: string; tags?: string[]; location?: string; description?: string; url?: string; apply_url?: string; date?: string };
  const jobs = ((await (await get("https://remoteok.com/api")).json()) as Job[]).slice(1);
  return jobs
    .filter((j) => j.id && j.company && j.position)
    .map((j) => ({ j, text: htmlToText(j.description ?? "") }))
    .filter(({ j, text }) => looksRelevant(j.position, `${(j.tags ?? []).join(" ")} ${text}`, keywords))
    .map(({ j, text }) => ({
      source: "remoteok" as const,
      sourceId: String(j.id),
      company: j.company!.trim(),
      role: j.position,
      location: j.location || "Remote",
      url: j.url,
      companyUrl: pickCompanyUrl(text, j.company!, [j.apply_url]),
      description: clip(`${(j.tags ?? []).join(", ")}\n\n${text}`),
      postedAt: j.date ? new Date(j.date) : undefined,
    }));
}

/** Remotive's public API, every software-development job. */
async function remotive(keywords: string[]): Promise<RawLead[]> {
  type Job = { id: number; url: string; title: string; company_name: string; tags?: string[]; candidate_required_location?: string; publication_date?: string; description?: string; job_type?: string };
  const { jobs } = (await (await get("https://remotive.com/api/remote-jobs?category=software-dev&limit=300")).json()) as { jobs: Job[] };
  return jobs
    .map((j) => ({ j, text: htmlToText(j.description ?? "") }))
    .filter(({ j, text }) => looksRelevant(j.title, `${(j.tags ?? []).join(" ")} ${text}`, keywords))
    .map(({ j, text }) => ({
      source: "remotive" as const,
      sourceId: String(j.id),
      company: j.company_name.trim(),
      role: j.title,
      location: j.candidate_required_location || "Remote",
      url: j.url,
      companyUrl: pickCompanyUrl(text, j.company_name),
      description: clip(`${j.job_type ?? ""} ${(j.tags ?? []).join(", ")}\n\n${text}`),
      postedAt: j.publication_date ? new Date(j.publication_date) : undefined,
    }));
}

/** We Work Remotely's all-jobs RSS feed. Titles read "Company: Role". */
async function weWorkRemotely(keywords: string[]): Promise<RawLead[]> {
  const xml = await (await get("https://weworkremotely.com/remote-jobs.rss")).text();
  const tag = (item: string, name: string) => {
    const m = item.match(new RegExp(`<${name}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${name}>`));
    return m ? m[1].trim() : "";
  };
  const leads: RawLead[] = [];
  for (const [, item] of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const title = htmlToText(tag(item, "title"));
    const split = title.indexOf(":");
    if (split < 1) continue;
    const text = htmlToText(tag(item, "description"));
    const company = title.slice(0, split).trim();
    const role = title.slice(split + 1).trim();
    if (!looksRelevant(role, text, keywords)) continue;
    const link = tag(item, "link");
    leads.push({
      source: "wwr",
      sourceId: tag(item, "guid") || link,
      company,
      role,
      location: tag(item, "region") || "Remote",
      url: link,
      companyUrl: pickCompanyUrl(text, company),
      description: clip(text),
      postedAt: tag(item, "pubDate") ? new Date(tag(item, "pubDate")) : undefined,
    });
  }
  return leads;
}

/** Jobicy's public API, the latest 100 remote developer jobs. */
async function jobicy(keywords: string[]): Promise<RawLead[]> {
  type Job = { id: number; url: string; jobTitle: string; companyName: string; jobGeo?: string; jobType?: string[]; jobDescription?: string; pubDate?: string };
  const { jobs } = (await (await get("https://jobicy.com/api/v2/remote-jobs?count=100&industry=dev")).json()) as { jobs?: Job[] };
  return (jobs ?? [])
    .filter((j) => j.id && j.companyName && j.jobTitle)
    .map((j) => ({ j, text: htmlToText(j.jobDescription ?? "") }))
    .filter(({ j, text }) => looksRelevant(j.jobTitle, text, keywords))
    .map(({ j, text }) => ({
      source: "jobicy" as const,
      sourceId: String(j.id),
      company: j.companyName.trim(),
      role: j.jobTitle,
      location: j.jobGeo || "Remote",
      url: j.url,
      companyUrl: pickCompanyUrl(text, j.companyName),
      description: clip(`${(j.jobType ?? []).join(", ")}\n\n${text}`),
      postedAt: j.pubDate ? new Date(j.pubDate) : undefined,
    }));
}

export const SOURCES = { hn: hackerNews, remoteok: remoteOk, remotive, wwr: weWorkRemotely, jobicy } as const;
export const SOURCE_NAMES: Record<RawLead["source"], string> = {
  hn: "HN Who's Hiring",
  remoteok: "RemoteOK",
  remotive: "Remotive",
  wwr: "We Work Remotely",
  jobicy: "Jobicy",
};
