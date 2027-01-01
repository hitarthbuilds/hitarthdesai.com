// Server-only: the site written out as plain Markdown for language models (llms.txt and llms-full.txt).
import { PROFILE } from "@/content/profile";
import { getPost, getPosts } from "@/lib/posts";
import { ABOUT_QA, PRICING_QA, SYSTEMS_QA } from "./answers";
import { cases } from "./cases";
import { costs } from "./cost";
import { HIRE_QA, hires } from "./hire";
import { abs } from "./seo";
import { systems } from "./site";

const qa = (list: { q: string; a: string }[]) => list.map((x) => `**${x.q}**\n${x.a}`).join("\n\n");

const ABOUT = `# ${PROFILE.name}

> ${PROFILE.name} is an AI systems engineer based in Surat, Gujarat, India. He designs and builds websites, online stores, software, SaaS products and AI systems for clients worldwide, works on document-processing infrastructure at InfraDock AI, and writes field notes on putting language models into production.

- Site: ${PROFILE.url}
- GitHub: https://github.com/hitarthbuilds
- X: https://x.com/hitarthbuilds
- LinkedIn: ${PROFILE.linkedin}
- Hugging Face: https://huggingface.co/hitarthbuilds
- PyPI: https://pypi.org/user/hitarth_builds_10/
- Hire him: ${abs("/contact")}

Fixed prices: a landing page is $750 one-time; the care plan is $299 a month. Everything else is scoped first and quoted, with a written scope and a fixed price before any work starts. Prices are in US dollars.`;

const pagesList = () => `## Pages

- [Home](${abs("/")}): who he is and the nine client builds
- [Work](${abs("/work")}): all nine client builds, each with an indicative price for one like it
- [Pricing](${abs("/pricing")}): the two fixed prices, a quote builder, and answers to common questions
- [Systems](${abs("/systems")}): the AI layer and his open-source tools
- [Field notes](${abs("/blog")}): writing on production AI systems ([RSS](${abs("/rss.xml")}))
- [About](${abs("/about")}): background, education and what he does outside engineering
- [Contact](${abs("/contact")}): the enquiry form
- [Hire](${abs("/hire")}): every role he can be hired for, and how a project starts`;

/* The hire sheets and the cost guides: the questions a buyer asks, each with a page that answers it. */
const hiring = (full: boolean) =>
  `## Hiring Hitarth Desai\n\n${hires
    .map((h) => {
      const head = `- [${h.title}](${abs(`/hire/${h.slug}`)}): ${h.desc}`;
      if (!full) return head;
      return `${head}\n${h.scopes.map((s) => `  - ${s.name}: ${s.text}`).join("\n")}\n${h.prices.map((p) => `  - ${p.what}: ${p.price} (${p.fixed ? "fixed" : "indicative starting point"}, ${p.time})`).join("\n")}`;
    })
    .join("\n")}`;

const costing = (full: boolean) =>
  `## What things cost\n\nThese are Hitarth Desai's own prices, not market averages. Only the landing page and the care plan are fixed; every other figure is an indicative starting point.\n\n${costs
    .map((c) => {
      const head = `- [${c.h1}](${abs(`/cost/${c.slug}`)}): ${c.answer.replace(/ with me\b/g, " with Hitarth Desai")}`;
      if (!full) return head;
      return `${head}\n${c.rows.map((r) => `  - ${r.what}: ${r.price} (${r.fixed ? "fixed" : "indicative starting point"}, ${r.time})`).join("\n")}`;
    })
    .join("\n")}`;

const work = (full: boolean) =>
  `## Client work\n\n${cases
    .map((c) => {
      const head = `- [${c.name}](${abs(c.href)}): ${c.type}${c.concept ? " (a concept, not a commissioned build)" : ""}, ${c.field.toLowerCase()}. ${c.line}`;
      if (!full) return head;
      const points = c.points.map((p) => `  - ${p.title ? `${p.title}: ` : ""}${p.text}`).join("\n");
      return `${head}\n  - Built with: ${c.stack.join(", ")}\n  - Live at: ${c.url}\n${points}`;
    })
    .join("\n")}`;

const tools = () => `## Open-source tools\n\n${systems.map((s) => `- [${s.name}](${s.href}): ${s.field}. ${s.line}`).join("\n")}`;

/** The index: who he is, what can be hired, and where everything is. */
export function llmsIndex() {
  const posts = getPosts();
  return [
    ABOUT,
    pagesList(),
    hiring(false),
    costing(false),
    work(false),
    tools(),
    `## Field notes\n\n${posts.map((p) => `- [${p.title}](${abs(`/blog/${p.slug}`)}) (${p.date}): ${p.excerpt ?? p.description}`).join("\n")}`,
    `## Optional\n\n- [Everything on one page](${abs("/llms-full.txt")}): the answers to common questions, every client build in detail and the full text of every field note`,
  ].join("\n\n") + "\n";
}

/** Everything, on one page: the answers, the builds in detail and every note in full. */
export function llmsFull() {
  const posts = getPosts();
  const notes = posts
    .map((p) => {
      const body = getPost(p.slug)?.body.trim() ?? "";
      return `### ${p.title}\n\nPublished ${p.date} · ${abs(`/blog/${p.slug}`)}\n\n${body}`;
    })
    .join("\n\n---\n\n");
  return [
    ABOUT,
    `## About ${PROFILE.name}\n\n${qa(ABOUT_QA)}`,
    `## Pricing and how a project works\n\n${qa(PRICING_QA)}`,
    `## AI systems\n\n${qa(SYSTEMS_QA)}`,
    hiring(true),
    `### Questions asked before hiring\n\n${qa([...HIRE_QA, ...hires.flatMap((h) => h.qa)])}`,
    costing(true),
    `### Questions asked about price\n\n${qa(costs.flatMap((c) => c.qa))}`,
    work(true),
    tools(),
    `## Field notes, in full\n\n${notes}`,
  ].join("\n\n") + "\n";
}
