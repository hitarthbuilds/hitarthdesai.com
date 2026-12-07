import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { PROFILE_FOR_OUTREACH } from "./profile";
import type { Settings } from "./settings";

/**
 * The AI that scores each job post against Hitarth's profile and writes the email sequence in the
 * same call. Two ways to run it:
 *
 * - Free (the default): Pollinations' anonymous text API, no account or key. It answers one request
 *   every 45 seconds per IP address, so leads are read one at a time.
 * - Claude: used instead when ANTHROPIC_API_KEY holds a real Anthropic key. Better emails, three
 *   leads at a time, and a web search for addresses the post doesn't give.
 */
export type AIProvider = "claude" | "free";

const anthropicKey = () => {
  const key = process.env.ANTHROPIC_API_KEY?.replace(/\s+/g, "");
  return key?.startsWith("sk-ant-") ? key : null;
};
export const aiProvider = (): AIProvider => (anthropicKey() ? "claude" : "free");
export const aiName = () => (aiProvider() === "claude" ? "Claude" : "the free AI");
/** Set but not an Anthropic key (they start with sk-ant-), so it's ignored. */
export const badAnthropicKey = () => !!process.env.ANTHROPIC_API_KEY?.trim() && !anthropicKey();
/** Only Claude can search the web for an address a post doesn't give. */
export const canSearchWeb = () => aiProvider() === "claude";

/**
 * The AI service can't be used right now (key rejected, out of credit, rate limit, outage). The
 * engine stops checking for this run and leaves the remaining leads unchecked for the next one.
 */
export class AIUnavailable extends Error {
  /** True when it won't fix itself (bad key, no credit); false for busy or slow. */
  readonly persistent: boolean;
  readonly link?: string;
  constructor(message: string, options: { persistent?: boolean; link?: string } = {}) {
    super(message);
    this.name = "AIUnavailable";
    this.persistent = options.persistent ?? false;
    this.link = options.link;
  }
}

const Draft = z.object({
  fit_score: z.number().describe("0–100: how likely this company is to hire Hitarth for contract AI work"),
  fit_reason: z.string().describe("One or two sentences explaining the score"),
  company_country: z.string().describe("Country where the company is based, or 'Unknown'"),
  based_in_excluded_country: z.boolean().describe("True if the company is headquartered in an excluded country or the post is for an office there"),
  is_recruiter_or_agency: z.boolean(),
  contact_name: z.string().nullable().describe("First name of a person the post explicitly says to contact, else null"),
  contact_email: z.string().nullable().describe("The best address from the candidate list, copied exactly, else null"),
  subject: z.string().nullable().describe("Null when the lead won't be emailed"),
  body: z.string().nullable().describe("First email, plain text, no signature; null when the lead won't be emailed"),
  followup_1: z.string().nullable().describe("First follow-up, plain text, no signature"),
  followup_2: z.string().nullable().describe("Final follow-up, plain text, no signature"),
});
export type DraftResult = z.infer<typeof Draft>;

function system(settings: Settings) {
  return `You find client work for Hitarth Desai and write his first-touch emails. He builds websites, landing pages, SaaS products, web apps, mobile apps and AI features for clients. You read one job post at a time.

## Hitarth
${PROFILE_FOR_OUTREACH}

## What he offers
${settings.offer}

## Scoring (fit_score)
Score how likely the company is to pay him to build something, not how well he matches the full-time job description.
- 80–100: a startup or small/mid-size team that needs something he builds: a website or landing page, a SaaS product or web app (front end, full stack or back end), a mobile app, or an AI feature (LLM agents, document extraction, RAG). Posts that ask for freelancers, contractors or agencies, or that need an MVP or new product built, belong here too.
- 50–79: the work fits but the outside-help angle is weaker (a narrowly specialised or very senior role he only partly covers, or a team that seems to want only in-house hires).
- 0–49: work he doesn't do (hardware, embedded, pure security, sales, support, design-only, and similar); on-site only; needs citizenship, clearance or local residency for any engagement; a recruiter, staffing agency or job aggregator; or a large enterprise that hires only through formal channels.
- Excluded countries: ${settings.excludeCountries.join(", ") || "none"}. If the company is headquartered in one, or the post is for an office there, set based_in_excluded_country to true and score below 30. A company based elsewhere that also hires remotely in an excluded country is fine (false).

## Writing the emails
- Write as Hitarth, first person, plain text. No markdown, no links, no emoji, no exclamation marks, no sign-off or name at the end (a signature is added).
- Greeting: "Hi <first name>," when contact_name is known, otherwise "Hi <Company> team,".
- First email: 70–120 words. Open with something specific from their post (what they are building or the problem the role solves) and say where he saw it (the source is given). Connect it to one or two concrete things from his profile that match (for a website or web app, his Next.js and React work; for a SaaS, the products he built at SeerFlow or InfraDock; for AI, the agent and extraction work), then the offer in one sentence (contract, remote, can start with a small scoped piece). End with one low-friction question, such as whether a 15-minute call next week is worth it, or whether he should send a short plan for the problem.
- Subject: under 8 words, specific to them, sentence case, no clickbait.
- followup_1 (sent a few days later as a reply): under 60 words. Add one new, useful idea about their problem; don't repeat the first email or guilt-trip.
- followup_2 (the last one): under 45 words. Close the loop politely and leave the door open.
- Only claim what is in his profile. Never invent clients, numbers, availability dates or familiarity with their product. Don't pretend to apply for the full-time role; this is an offer of contract help.
- Only write the emails when fit_score is ${settings.minScore} or more and the lead isn't excluded or a recruiter; otherwise set subject, body and both follow-ups to null.

## contact_email
Pick from the candidate addresses provided, copied exactly. Prefer a named person who asked to be contacted, then founders/hello/team/contact addresses, then jobs/careers. Null if there are none.`;
}

export type LeadForAI = {
  source: string;
  company: string;
  role: string | null;
  location: string | null;
  url: string | null;
  companyUrl: string | null;
  description: string;
  candidates: string[];
};

function leadMessage(lead: LeadForAI, maxPost: number) {
  return [
    `Source: ${lead.source}`,
    `Company: ${lead.company}`,
    `Role: ${lead.role ?? "not stated"}`,
    `Location: ${lead.location ?? "not stated"}`,
    `Post URL: ${lead.url ?? "none"}`,
    `Company website: ${lead.companyUrl ?? "unknown"}`,
    `Candidate contact addresses: ${lead.candidates.length ? lead.candidates.join(", ") : "none"}`,
    "",
    "<post>",
    lead.description.slice(0, maxPost),
    "</post>",
  ].join("\n");
}

/**
 * Scores one lead and drafts its emails. Returns null when the AI declined or its answer couldn't
 * be read; throws AIUnavailable when the service itself can't be used right now.
 */
export async function draftLead(settings: Settings, lead: LeadForAI, provider = aiProvider()): Promise<DraftResult | null> {
  return provider === "claude" ? draftWithClaude(settings, lead) : draftWithFreeAI(settings, lead);
}

// ── Claude ──────────────────────────────────────────────────────────────────

const MODEL = "claude-opus-5-5";
let client: Anthropic | null = null;
const anthropic = () => (client ??= new Anthropic({ apiKey: anthropicKey(), maxRetries: 2, timeout: 150_000 }));

/** Turns the errors that mean "Claude can't be used at all right now" into AIUnavailable. */
function claudeUnavailable(error: unknown): never {
  if (error instanceof Anthropic.APIError) {
    const text = error.message;
    if (error.status === 401)
      throw new AIUnavailable("Anthropic didn’t accept the API key in ANTHROPIC_API_KEY, so the free AI is used instead.", { persistent: true });
    if (error.status === 402 || /credit balance/i.test(text))
      throw new AIUnavailable("The Anthropic account is out of credit, so the free AI is used instead.", {
        persistent: true,
        link: "https://console.anthropic.com/settings/billing",
      });
    if (error.status === 403)
      throw new AIUnavailable(`Anthropic refused the request (${text.slice(0, 120)}), so the free AI is used instead.`, { persistent: true });
    if (error.status === 429) throw new AIUnavailable("Claude is rate-limited right now; it’ll carry on next run.");
    if (error.status === 529 || (error.status ?? 0) >= 500) throw new AIUnavailable("Claude is overloaded right now; it’ll carry on next run.");
  }
  throw error;
}

async function draftWithClaude(settings: Settings, lead: LeadForAI): Promise<DraftResult | null> {
  try {
    const response = await anthropic().beta.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      thinking: { type: "adaptive" },
      output_config: { effort: "medium", format: betaZodOutputFormat(Draft) },
      system: [{ type: "text", text: system(settings), cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content: leadMessage(lead, 20_000) }],
    });
    if (response.stop_reason === "refusal" || !response.parsed_output) return null;
    return response.parsed_output;
  } catch (error) {
    claudeUnavailable(error);
  }
}

const Contact = z.object({
  website: z.string().nullable(),
  email: z.string().nullable(),
  source_url: z.string().nullable(),
  confidence: z.enum(["high", "medium", "low"]),
});
export type ContactResult = z.infer<typeof Contact>;

/**
 * Finds a company's website and an email address the company itself publishes, using Claude's
 * web search and fetch tools. Returns null when nothing trustworthy turns up, or without Claude.
 */
export async function findContact(
  lead: { company: string; role: string | null; url: string | null; companyUrl: string | null; description: string },
  provider = aiProvider(),
) {
  if (provider !== "claude") return null;
  const messages: Anthropic.Beta.BetaMessageParam[] = [
    {
      role: "user",
      content: `Find the official website of this company and one email address the company itself publishes for getting in touch (on its own site, docs, GitHub organisation or the job post). Prefer founders@, hello@, team@, contact@ or a named founder or engineering lead; jobs@ or careers@ only as a last resort.

Rules: never guess an address from a naming pattern, never use data-broker or lead-database sites, and never return a personal address that isn't published by the company. If you can't find one, return null for email.

Company: ${lead.company}
Hiring for: ${lead.role ?? "not stated"}
Website, if known: ${lead.companyUrl ?? "unknown"}
Job post: ${lead.url ?? "none"}
Post excerpt: ${lead.description.slice(0, 1500)}

When you are done, reply with only this JSON: {"website": string|null, "email": string|null, "source_url": string|null (the page where the email appears), "confidence": "high"|"medium"|"low"}`,
    },
  ];
  const tools: Anthropic.Beta.BetaToolUnion[] = [
    { type: "web_search_20260209", name: "web_search", max_uses: 3 },
    { type: "web_fetch_20260209", name: "web_fetch", max_uses: 3 },
  ];

  for (let turn = 0; turn < 4; turn++) {
    let response: Anthropic.Beta.BetaMessage;
    try {
      response = await anthropic().beta.messages.create({
        model: MODEL,
        max_tokens: 16000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "low" },
        tools,
        messages,
      });
    } catch (error) {
      claudeUnavailable(error);
    }
    if (response.stop_reason === "refusal") return null;
    if (response.stop_reason === "pause_turn") {
      messages.push({ role: "assistant", content: response.content });
      continue;
    }
    const text = response.content
      .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
      .map((b) => b.text)
      .join("\n");
    return parseLoose(text, Contact);
  }
  return null;
}

// ── Free AI (Pollinations) ──────────────────────────────────────────────────

const FREE_URL = "https://text.pollinations.ai/openai";
/** The anonymous tier allows one reply every 45 seconds per IP address. */
const FREE_GAP_MS = 46_000;
/** Longest the engine waits for its turn before giving up until the next run. */
const FREE_MAX_WAIT_MS = 50_000;
const FREE_TIMEOUT_MS = 60_000;
/** One slot per server instance; the API answers 402 with a Retry-After if another caller used it. */
let freeSlotAt = 0;

const DRAFT_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: Object.keys(Draft.shape),
  properties: {
    fit_score: { type: "integer", description: "0–100" },
    fit_reason: { type: "string" },
    company_country: { type: "string" },
    based_in_excluded_country: { type: "boolean" },
    is_recruiter_or_agency: { type: "boolean" },
    contact_name: { type: ["string", "null"] },
    contact_email: { type: ["string", "null"] },
    subject: { type: ["string", "null"] },
    body: { type: ["string", "null"] },
    followup_1: { type: ["string", "null"] },
    followup_2: { type: ["string", "null"] },
  },
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function freeChat(systemPrompt: string, user: string): Promise<string> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const wait = freeSlotAt - Date.now();
    if (wait > FREE_MAX_WAIT_MS) throw new AIUnavailable("The free AI is busy; it’ll carry on next run.");
    if (wait > 0) await sleep(wait);
    freeSlotAt = Date.now() + FREE_GAP_MS;

    let res: Response;
    try {
      res = await fetch(FREE_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "openai",
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: user },
          ],
          response_format: { type: "json_schema", json_schema: { name: "lead", strict: true, schema: DRAFT_JSON_SCHEMA } },
        }),
        signal: AbortSignal.timeout(FREE_TIMEOUT_MS),
      });
    } catch {
      throw new AIUnavailable("The free AI didn’t answer in time; it’ll carry on next run.");
    }
    if (res.status === 402 || res.status === 429) {
      const after = Number(res.headers.get("retry-after"));
      freeSlotAt = Date.now() + (Number.isFinite(after) && after > 0 ? after * 1000 + 1_000 : FREE_GAP_MS);
      continue;
    }
    if (!res.ok) throw new AIUnavailable(`The free AI is having problems (error ${res.status}); it’ll carry on next run.`);
    const json = (await res.json().catch(() => null)) as { choices?: { message?: { content?: string } }[] } | null;
    return json?.choices?.[0]?.message?.content ?? "";
  }
  throw new AIUnavailable("The free AI is busy; it’ll carry on next run.");
}

async function draftWithFreeAI(settings: Settings, lead: LeadForAI): Promise<DraftResult | null> {
  // Its window is smaller than Claude's, so long posts are cut.
  const text = await freeChat(system(settings), leadMessage(lead, 7_000));
  return parseLoose(text, Draft);
}

/**
 * Reads a JSON object from a model's reply. The free model sometimes wraps the object in stray
 * text or repeats it, so every balanced {...} is tried and the last one that fits the schema wins.
 */
export function parseLoose<T>(text: string, schema: z.ZodType<T>): T | null {
  const attempt = (candidate: string) => {
    try {
      const result = schema.safeParse(JSON.parse(candidate));
      return result.success ? result.data : null;
    } catch {
      return null;
    }
  };
  const whole = attempt(text.trim());
  if (whole) return whole;

  const objects: string[] = [];
  for (let start = text.indexOf("{"); start !== -1; start = text.indexOf("{", start + 1)) {
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let i = start; i < text.length; i++) {
      const c = text[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (c === "\\") escaped = true;
        else if (c === '"') inString = false;
      } else if (c === '"') inString = true;
      else if (c === "{") depth++;
      else if (c === "}" && --depth === 0) {
        objects.push(text.slice(start, i + 1));
        break;
      }
    }
  }
  for (const candidate of objects.reverse()) {
    const parsed = attempt(candidate);
    if (parsed) return parsed;
  }
  return null;
}
