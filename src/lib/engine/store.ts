import "server-only";
import { q } from "./db";
import { checkLeadEmail } from "./verify";

/** Every state a lead moves through, worded for the admin panel. */
export const LEAD_STATUSES = {
  new: "Not checked yet",
  ready: "Email ready",
  queued: "Sending soon",
  no_contact: "Good fit, no email address",
  contacted: "Emailed, waiting for reply",
  done: "No reply after follow-ups",
  replied: "Replied",
  low_fit: "Not a good fit",
  filtered: "Skipped automatically",
  duplicate: "Duplicate",
  skipped: "You skipped it",
  bad_email: "Email address doesn’t work",
  bounced: "Email bounced",
  unsubscribed: "Unsubscribed",
  suppressed: "Do not contact",
  error: "Something went wrong",
} as const;

/** How the companies list groups those states. */
export const LEAD_GROUPS = {
  good: {
    label: "Good fits",
    statuses: ["ready", "queued", "no_contact"],
    note: "The AI thinks these companies could hire you. Their emails are written; the ones with an address get sent automatically.",
  },
  emailed: {
    label: "Emailed",
    statuses: ["contacted", "done"],
    note: "You’ve emailed them. Follow-ups go out by themselves and stop the moment they reply.",
  },
  replied: { label: "Replied", statuses: ["replied"], note: "They wrote back. Answer them from your inbox." },
  unchecked: {
    label: "Not checked yet",
    statuses: ["new"],
    note: "Found on job boards, waiting for the AI to read them against your résumé. Ones that give an email address go first.",
  },
  notfit: {
    label: "Not a fit",
    statuses: ["low_fit", "filtered", "duplicate", "skipped"],
    note: "Low scores, Indian companies, recruiters, duplicates and ones you skipped. None of these get emailed.",
  },
  problems: {
    label: "Problems",
    statuses: ["bad_email", "bounced", "unsubscribed", "suppressed", "error"],
    note: "Addresses that don’t work, bounced or unsubscribed, and anything that failed. None of these get emailed.",
  },
} as const;
export type LeadGroup = keyof typeof LEAD_GROUPS;

export type LeadStatus = keyof typeof LEAD_STATUSES;

export type Lead = {
  id: string;
  source: string;
  source_id: string;
  company: string;
  role: string | null;
  location: string | null;
  url: string | null;
  company_url: string | null;
  domain: string | null;
  description: string;
  found_emails: string[];
  contact_email: string | null;
  contact_name: string | null;
  country: string | null;
  score: number | null;
  reason: string | null;
  status: LeadStatus;
  posted_at: string | null;
  created_at: string;
  updated_at: string;
  qualified_at: string | null;
  looked_up_at: string | null;
  /** Whether the address can receive email (verify.ts): "ok", "bad", or null when not checked. */
  email_check: "ok" | "bad" | null;
  email_check_note: string | null;
  email_checked_at: string | null;
  /** The ranking model's estimate, 0 to 1 (ranker.ts), and your own vote, 1 or -1. */
  match: number | null;
  vote: number | null;
};

export type Email = {
  id: string;
  lead_id: string;
  step: number;
  to_email: string;
  subject: string;
  body: string;
  status: "draft" | "scheduled" | "sending" | "sent" | "failed" | "cancelled";
  send_after: string;
  sent_at: string | null;
  message_id: string | null;
  /** The mailbox it went out from; null means Gmail. */
  sent_from: string | null;
  error: string | null;
  created_at: string;
};

/** Lead states in which the company has already heard from us (or asked not to). */
export const TOUCHED = ["queued", "contacted", "replied", "done", "bounced", "unsubscribed"];

export async function setLeadStatus(id: string | number, status: LeadStatus, reason?: string) {
  await q(
    `update leads set status = $2, reason = coalesce($3, reason), updated_at = now() where id = $1`,
    [id, status, reason ?? null],
  );
}

/** Stops whatever hasn't gone out yet for a lead. Drafts stay editable. */
export async function cancelScheduled(leadId: string | number) {
  await q(`update emails set status = 'cancelled' where lead_id = $1 and status = 'scheduled'`, [leadId]);
}

/** Adds an address to the do-not-contact list and stops every sequence going to it. */
export async function suppress(email: string, reason: "unsubscribed" | "bounced" | "manual") {
  const address = email.trim().toLowerCase();
  if (!address.includes("@")) return;
  await q(`insert into suppressions (email, reason) values ($1, $2) on conflict (email) do nothing`, [address, reason]);
  const status: LeadStatus = reason === "bounced" ? "bounced" : reason === "unsubscribed" ? "unsubscribed" : "suppressed";
  const leads = await q<{ id: string }>(
    `update leads set status = $2, updated_at = now()
     where lower(contact_email) = $1 and status in ('ready', 'queued', 'contacted', 'done', 'no_contact')
     returning id`,
    [address, status],
  );
  for (const lead of leads) await cancelScheduled(lead.id);
}

export async function isSuppressed(email: string) {
  const rows = await q(`select 1 from suppressions where email = $1`, [email.trim().toLowerCase()]);
  return rows.length > 0;
}

/** A reply stops the rest of the sequence. */
export async function markReplied(leadId: string | number) {
  await setLeadStatus(leadId, "replied");
  await cancelScheduled(leadId);
}

/** True if another lead at the same company or domain has already been contacted or queued. */
export async function companyAlreadyTouched(lead: Pick<Lead, "id" | "company" | "domain">) {
  const rows = await q(
    `select 1 from leads
     where id <> $1 and status = any($4::text[])
       and (lower(company) = lower($2) or ($3::text is not null and domain = $3))
     limit 1`,
    [lead.id, lead.company, lead.domain, TOUCHED],
  );
  return rows.length > 0;
}

/**
 * Puts a lead's drafts on the schedule: the first email goes out on the next sending run, each
 * follow-up gets its date once the email before it has been sent.
 */
export async function queueLead(leadId: string | number) {
  const [lead] = await q<Lead>(`select * from leads where id = $1`, [leadId]);
  if (!lead?.contact_email) return "This lead has no email address yet.";
  if (await isSuppressed(lead.contact_email)) {
    await setLeadStatus(lead.id, "suppressed", "Address is on the do-not-contact list.");
    return "That address is on the do-not-contact list.";
  }
  if (await companyAlreadyTouched(lead)) {
    await setLeadStatus(lead.id, "duplicate", "Another lead at this company was already contacted.");
    return "Another lead at this company was already contacted.";
  }
  const check = await checkLeadEmail(lead.id, lead.contact_email);
  if (check.state === "bad") {
    await setLeadStatus(lead.id, "bad_email");
    return `That address won’t work: ${check.note}`;
  }
  if (check.state === "unknown") return `${check.note} It’ll try again on the next run.`;
  const drafts = await q<Email>(`select * from emails where lead_id = $1 and status in ('draft', 'cancelled') order by step`, [lead.id]);
  if (!drafts.some((e) => e.step === 0)) return "There's no first email to send.";
  await q(
    `update emails set status = 'scheduled', to_email = $2,
       send_after = case when step = 0 then now() else 'infinity'::timestamptz end
     where lead_id = $1 and status in ('draft', 'cancelled')`,
    [lead.id, lead.contact_email],
  );
  await setLeadStatus(lead.id, "queued");
  return null;
}

/** Saves the three emails for a lead as drafts (replacing unsent ones). */
export async function saveDrafts(leadId: string | number, to: string, subject: string, bodies: (string | null)[]) {
  for (const [step, body] of bodies.entries()) {
    if (!body?.trim()) {
      await q(`delete from emails where lead_id = $1 and step = $2 and status in ('draft', 'cancelled')`, [leadId, step]);
      continue;
    }
    await q(
      `insert into emails (lead_id, step, to_email, subject, body, status)
       values ($1, $2, $3, $4, $5, 'draft')
       on conflict (lead_id, step) do update
         set to_email = excluded.to_email, subject = excluded.subject, body = excluded.body
         where emails.status in ('draft', 'scheduled', 'cancelled')`,
      [leadId, step, to, subject, body.trim()],
    );
  }
}
