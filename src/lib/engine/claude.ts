import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { PROFILE_FOR_OUTREACH } from "./profile";
import type { Settings } from "./settings";

/**
 * Claude scores each job post against Hitarth's profile and writes the email sequence in the same
 * call, then (only for good leads with no email in the post) searches the web for a published
 * contact address. Claude Opus 5.5 with server-side fallbacks, so a refused request is retried on
 * another model instead of failing.
 */
export const MODEL = "claude-opus-5-5";
export const hasClaude = () => !!process.env.ANTHROPIC_API_KEY;

let client: Anthropic | null = null;
const anthropic = () => (client ??= new Anthropic({ maxRetries: 2, timeout: 150_000 }));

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
  return `You find contract work for Hitarth Desai and write his first-touch emails. You read one job post at a time.

## Hitarth
${PROFILE_FOR_OUTREACH}

## What he offers
${settings.offer}

## Scoring (fit_score)
- 80–100: the work is squarely his (LLM agents and tool calling, document or data extraction, RAG, LLM evaluation, Python data pipelines), and the company is a startup or small/mid-size team that could plausibly use a remote contractor while it hires.
- 50–79: related but partial (general backend or data work with some AI, or a very senior or specialised role he only partly covers).
- 0–49: unrelated work; on-site only; needs citizenship, clearance or local residency for any engagement; a recruiter, staffing agency or job aggregator; or a large enterprise that hires only through formal channels.
- Excluded countries: ${settings.excludeCountries.join(", ") || "none"}. If the company is headquartered in one, or the post is for an office there, set based_in_excluded_country to true and score below 30. A company based elsewhere that also hires remotely in an excluded country is fine (false).

## Writing the emails
- Write as Hitarth, first person, plain text. No markdown, no links, no emoji, no exclamation marks, no sign-off or name at the end (a signature is added).
- Greeting: "Hi <first name>," when contact_name is known, otherwise "Hi <Company> team,".
- First email: 70–120 words. Open with something specific from their post (what they are building or the problem the role solves) and say where he saw it (the source is given). Connect it to one or two concrete things from his experience that match, then the offer in one sentence (contract, remote, can start with a small scoped piece). End with one low-friction question, such as whether a 15-minute call next week is worth it, or whether he should send a short plan for the problem.
- Subject: under 8 words, specific to them, sentence case, no clickbait.
- followup_1 (sent a few days later as a reply): under 60 words. Add one new, useful idea about their problem; don't repeat the first email or guilt-trip.
- followup_2 (the last one): under 45 words. Close the loop politely and leave the door open.
- Only claim what is in his profile. Never invent clients, numbers, availability dates or familiarity with their product. Don't pretend to apply for the full-time role; this is an offer of contract help.
- Only write the emails when fit_score is ${settings.minScore} or more and the lead isn't excluded or a recruiter; otherwise set subject, body and both follow-ups to null.

## contact_email
Pick from the candidate addresses provided, copied exactly. Prefer a named person who asked to be contacted, then founders/hello/team/contact addresses, then jobs/careers. Null if there are none.`;
}

/** Scores one lead and drafts its emails. Returns null if Claude declined the request. */
export async function draftWithClaude(
  settings: Settings,
  lead: { source: string; company: string; role: string | null; location: string | null; url: string | null; companyUrl: string | null; description: string; candidates: string[] },
): Promise<DraftResult | null> {
  const response = await anthropic().beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    thinking: { type: "adaptive" },
    output_config: { effort: "medium", format: betaZodOutputFormat(Draft) },
    system: [{ type: "text", text: system(settings), cache_control: { type: "ephemeral" } }],
    messages: [
      {
        role: "user",
        content: [
          `Source: ${lead.source}`,
          `Company: ${lead.company}`,
          `Role: ${lead.role ?? "not stated"}`,
          `Location: ${lead.location ?? "not stated"}`,
          `Post URL: ${lead.url ?? "none"}`,
          `Company website: ${lead.companyUrl ?? "unknown"}`,
          `Candidate contact addresses: ${lead.candidates.length ? lead.candidates.join(", ") : "none"}`,
          "",
          "<post>",
          lead.description,
          "</post>",
        ].join("\n"),
      },
    ],
  });
  if (response.stop_reason === "refusal" || !response.parsed_output) return null;
  return response.parsed_output;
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
 * web search and fetch tools. Returns null when nothing trustworthy turns up.
 */
export async function findContactWithClaude(lead: { company: string; role: string | null; url: string | null; companyUrl: string | null; description: string }) {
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
    const response = await anthropic().beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low" },
      tools,
      messages,
    });
    if (response.stop_reason === "refusal") return null;
    if (response.stop_reason === "pause_turn") {
      messages.push({ role: "assistant", content: response.content });
      continue;
    }
    const text = response.content
      .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
      .map((b) => b.text)
      .join("\n");
    const json = text.match(/\{[\s\S]*\}/g)?.pop();
    if (!json) return null;
    try {
      return Contact.parse(JSON.parse(json));
    } catch {
      return null;
    }
  }
  return null;
}
