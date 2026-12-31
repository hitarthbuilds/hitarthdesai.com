"use server";
import { refresh, revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import type { AuthenticationResponseJSON, RegistrationResponseJSON } from "@simplewebauthn/server";
import { logout, requireAdmin } from "@/lib/engine/auth";
import { q } from "@/lib/engine/db";
import { runEngine } from "@/lib/engine/engine";
import { FREE_MAIL } from "@/lib/engine/enrich";
import { gmailProblem, reportHealth } from "@/lib/engine/health";
import { gmailKey, gmailSetupProblem, sendEmail, senderAddress } from "@/lib/engine/mailer";
import { enrolOptions, enrolVerify, removePasskey, sessionPasskey, signInOptions, signInVerify } from "@/lib/engine/passkeys";
import { DEFAULTS, getSettings, saveSettings, type Settings } from "@/lib/engine/settings";
import { cancelScheduled, markReplied, queueLead, saveDrafts, setLeadStatus, suppress, type Lead } from "@/lib/engine/store";
import { checkEmail, saveCheck } from "@/lib/engine/verify";
import { PROJECTS } from "@/content/projects";
import { later } from "@/lib/advisor";
import { TESTIMONIAL_PATHS, TESTIMONIALS_TAG } from "@/lib/testimonials";

const str = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
function back(path: string, message: string, tone: "ok" | "err" = "ok"): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}${tone}=${encodeURIComponent(message)}`);
}

// Signing in. These four are called from the browser by the sign-in page and Settings, with the
// answer the device's passkey gave; passkeys.ts decides who is allowed to do what.
export async function passkeySignInOptions() {
  return signInOptions();
}

export async function passkeySignIn(response: AuthenticationResponseJSON) {
  return signInVerify(response);
}

export async function passkeyEnrolOptions(code: string) {
  return enrolOptions(String(code ?? "").slice(0, 200));
}

export async function passkeyEnrol(response: RegistrationResponseJSON, code: string) {
  return enrolVerify(response, String(code ?? "").slice(0, 200));
}

export async function deletePasskey(form: FormData) {
  await requireAdmin();
  const id = str(form, "id");
  const mine = await sessionPasskey();
  const result = await removePasskey(id);
  // Removing the passkey this browser came in with ends its session, so it goes back to the door.
  if (result.ok && id === mine) {
    await logout();
    redirect("/admin/login");
  }
  back("/admin/settings", result.ok ? "Passkey removed." : result.error, result.ok ? "ok" : "err");
}

export async function signOut() {
  await logout();
  redirect("/admin/login");
}

export async function setPaused(form: FormData) {
  await requireAdmin();
  const paused = str(form, "paused") === "1";
  await saveSettings({ paused });
  back("/admin", paused ? "Sending is off. Nothing will be emailed until you turn it back on." : "Sending is on. Emails go out during the next sending window.");
}

export async function runNow() {
  await requireAdmin();
  const summary = await runEngine({ discover: true, budgetMs: 240_000 });
  back("/admin", summary || "Done. Nothing new right now.");
}

export async function sendTest() {
  await requireAdmin();
  const setup = gmailSetupProblem();
  if (setup) back("/admin", setup, "err");
  const settings = await getSettings();
  try {
    await sendEmail(settings, {
      to: senderAddress(),
      subject: "Outreach engine test",
      body: "Hi,\n\nThis is a test from the outreach engine on hitarthdesai.com. If you're reading it, sending works.",
    });
  } catch (error) {
    const signIn = gmailProblem(error);
    if (signIn) await reportHealth("gmail", false, signIn, { key: gmailKey() });
    back("/admin", signIn ?? `Sending failed: ${error instanceof Error ? error.message : String(error)}`, "err");
  }
  await reportHealth("gmail", true);
  back("/admin", `Test email sent to ${senderAddress()}. Check that inbox.`);
}

// ── Leads ───────────────────────────────────────────────────────────────────

/** Saves the address and drafts, and optionally queues the lead in the same step. */
export async function saveLead(form: FormData) {
  await requireAdmin();
  const id = str(form, "id");
  const path = `/admin/leads/${id}`;
  const [lead] = await q<Lead>(`select * from leads where id = $1`, [id]);
  if (!lead) back("/admin/leads", "That company is no longer in the list.", "err");

  const email = str(form, "contact_email").toLowerCase() || null;
  if (email && !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email)) back(path, "That email address doesn't look right.", "err");
  const changed = email !== (lead.contact_email?.toLowerCase() ?? null);
  const check = email && changed ? await checkEmail(email) : null;
  if (check?.state === "bad") back(path, `That address won’t work: ${check.note}`, "err");
  const domain = lead.domain ?? (email && !FREE_MAIL.test(email) ? email.split("@")[1] : null);
  await q(
    `update leads set contact_email = $2, domain = $3, updated_at = now(),
       email_check = case when $4 then null else email_check end,
       email_check_note = case when $4 then null else email_check_note end,
       email_checked_at = case when $4 then null else email_checked_at end
     where id = $1`,
    [id, email, domain, changed],
  );
  if (check) await saveCheck(id, check);

  const subject = str(form, "subject");
  const bodies = [str(form, "body0"), str(form, "body1"), str(form, "body2")];
  if (subject && bodies[0]) await saveDrafts(id, email ?? "", subject, bodies);
  if (email) await q(`update emails set to_email = $2 where lead_id = $1 and status in ('draft', 'scheduled')`, [id, email]);

  if (str(form, "intent") === "queue") {
    if (!subject || !bodies[0]) back(path, "Write a subject and a first email before queueing.", "err");
    const problem = await queueLead(id);
    if (problem) back(path, problem, "err");
    back(path, "Lined up. The first email goes out in the next sending window.");
  }
  if (email && ["no_contact", "low_fit", "skipped", "error", "bad_email"].includes(lead.status) && subject && bodies[0]) {
    await setLeadStatus(id, "ready");
  }
  back(path, "Saved.");
}

export async function skipLead(form: FormData) {
  await requireAdmin();
  const id = str(form, "id");
  await cancelScheduled(id);
  await setLeadStatus(id, "skipped");
  back(`/admin/leads/${id}`, "Skipped. Nothing will be sent to this company.");
}

export async function markLeadReplied(form: FormData) {
  await requireAdmin();
  const id = str(form, "id");
  await markReplied(id);
  back(`/admin/leads/${id}`, "Marked as replied. No more follow-ups will go out.");
}

export async function rescoreLead(form: FormData) {
  await requireAdmin();
  const id = str(form, "id");
  await q(`delete from emails where lead_id = $1 and status in ('draft', 'cancelled')`, [id]);
  await q(`update leads set status = 'new', score = null, qualified_at = null, updated_at = now() where id = $1`, [id]);
  back(`/admin/leads/${id}`, "The AI will read this post again on one of the next runs (they happen every 15 minutes).");
}

export async function suppressLead(form: FormData) {
  await requireAdmin();
  const id = str(form, "id");
  const [lead] = await q<Lead>(`select contact_email from leads where id = $1`, [id]);
  if (lead?.contact_email) await suppress(lead.contact_email, "manual");
  await cancelScheduled(id);
  await setLeadStatus(id, "suppressed");
  back(`/admin/leads/${id}`, "Added to your do-not-contact list.");
}

/** Teaches the ranking model: more, or fewer, companies like this one. Pressing it again undoes it. */
export async function voteLead(form: FormData) {
  await requireAdmin();
  const id = str(form, "id");
  const vote = str(form, "vote") === "up" ? 1 : -1;
  const [lead] = await q<{ vote: number | null }>(`update leads set vote = case when vote = $2 then null else $2::int end where id = $1 returning vote`, [id, vote]);
  back(`/admin/leads/${id}`, lead?.vote == null ? "Vote removed." : "Noted. The ranking learns from it within a few hours.");
}

// ── Income, enquiries and next steps ────────────────────────────────────────

/** Where a form asked to be sent back to; only pages of the panel itself. */
const from = (form: FormData, fallback = "/admin") => {
  const path = str(form, "back");
  return /^\/admin(\/[a-z0-9/-]*)?$/.test(path) ? path : fallback;
};
const digits = (value: string) => (/^\d+$/.test(value) ? value : null);

/**
 * Records money received: from an outreach lead, from an enquiry, or from a client named by hand.
 * A retainer is one month of a monthly payment; it is recorded again each month it is paid.
 */
export async function addPayment(form: FormData) {
  await requireAdmin();
  const lead = digits(str(form, "id") || str(form, "lead"));
  const enquiry = digits(str(form, "enquiry"));
  const client = str(form, "client").slice(0, 80);
  const to = from(form, lead ? `/admin/leads/${lead}` : "/admin");
  const amount = Number(str(form, "amount").replace(/[₹,\s]/g, ""));
  if (!Number.isFinite(amount) || amount < 1 || amount > 100_000_000) back(to, "Enter the amount in rupees, e.g. 25000.", "err");
  if (!lead && !enquiry && !client) back(to, "Say who paid.", "err");
  const retainer = form.get("retainer") === "on";
  await q(`insert into payments (lead_id, enquiry_id, client, amount, retainer) values ($1, $2, $3, $4, $5)`, [lead, enquiry, lead || enquiry ? null : client, Math.round(amount), retainer]);
  if (lead) await markReplied(lead);
  if (enquiry) await q(`update enquiries set done = true, lost = false, answered_at = coalesce(answered_at, now()) where id = $1`, [enquiry]);
  back(to, retainer ? "Added as a retainer payment." : "Added to this month’s income.");
}

/** The same client paid the same amount again: next month of a retainer. */
export async function repeatPayment(form: FormData) {
  await requireAdmin();
  const rows = await q(
    `insert into payments (lead_id, enquiry_id, client, amount, retainer) select lead_id, enquiry_id, client, amount, retainer from payments where id = $1 returning id`,
    [digits(str(form, "payment"))],
  );
  back(from(form), rows.length ? "Added again for this month." : "That payment is gone.", rows.length ? "ok" : "err");
}

export async function removePayment(form: FormData) {
  await requireAdmin();
  await q(`delete from payments where id = $1`, [digits(str(form, "payment"))]);
  const lead = digits(str(form, "id"));
  back(from(form, lead ? `/admin/leads/${lead}` : "/admin/income"), "Payment removed.");
}

/** Ticks off a project enquiry from the site's form once you've written back. */
export async function finishEnquiry(form: FormData) {
  await requireAdmin();
  await q(`update enquiries set done = true, answered_at = coalesce(answered_at, now()) where id = $1`, [digits(str(form, "id"))]);
  back("/admin", "Marked as answered.");
}

/** An enquiry that went nowhere. The advisor learns from these as much as from the ones that paid. */
export async function loseEnquiry(form: FormData) {
  await requireAdmin();
  await q(`update enquiries set done = true, lost = true, answered_at = coalesce(answered_at, now()) where id = $1`, [digits(str(form, "id"))]);
  back("/admin", "Marked as no deal.");
}

/** Takes a suggested step off Home for a while. */
export async function laterAdvice(form: FormData) {
  await requireAdmin();
  const key = str(form, "key").slice(0, 120);
  if (key) await later(key, int(str(form, "days"), 3, 1, 90));
  refresh();
}

// ── Outbox ──────────────────────────────────────────────────────────────────

export async function cancelEmail(form: FormData) {
  await requireAdmin();
  await q(`update emails set status = 'cancelled' where id = $1 and status = 'scheduled'`, [str(form, "id")]);
  refresh();
}

export async function retryEmail(form: FormData) {
  await requireAdmin();
  const [email] = await q<{ lead_id: string }>(
    `update emails set status = 'scheduled', send_after = now(), error = null where id = $1 and status = 'failed' returning lead_id`,
    [str(form, "id")],
  );
  if (email) await q(`update leads set status = 'queued' where id = $1 and status in ('error', 'ready')`, [email.lead_id]);
  refresh();
}

// ── Settings ────────────────────────────────────────────────────────────────

const lines = (value: string) => value.split(/[\n,]/).map((s) => s.trim()).filter(Boolean);
const int = (value: string, fallback: number, min: number, max: number) => {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
};

export async function updateSettings(form: FormData) {
  await requireAdmin();
  const patch: Partial<Settings> = {
    autoQueue: form.get("autoQueue") === "on",
    weekdaysOnly: form.get("weekdaysOnly") === "on",
    dailyCap: int(str(form, "dailyCap"), DEFAULTS.dailyCap, 0, 100),
    perRun: int(str(form, "perRun"), DEFAULTS.perRun, 1, 10),
    minScore: int(str(form, "minScore"), DEFAULTS.minScore, 0, 100),
    draftsPerDay: int(str(form, "draftsPerDay"), DEFAULTS.draftsPerDay, 0, 300),
    webLookupsPerDay: int(str(form, "webLookupsPerDay"), DEFAULTS.webLookupsPerDay, 0, 100),
    windowStartUtc: int(str(form, "windowStartUtc"), DEFAULTS.windowStartUtc, 0, 23),
    windowEndUtc: int(str(form, "windowEndUtc"), DEFAULTS.windowEndUtc, 0, 24),
    followUpDays: lines(str(form, "followUpDays")).map((d) => int(d, 4, 1, 60)).slice(0, 2),
    excludeCountries: lines(str(form, "excludeCountries")),
    keywords: lines(str(form, "keywords")),
    offer: str(form, "offer") || DEFAULTS.offer,
    signature: str(form, "signature") || DEFAULTS.signature,
    postalAddress: str(form, "postalAddress"),
    monthlyGoal: int(str(form, "monthlyGoal"), DEFAULTS.monthlyGoal, 1000, 100_000_000),
  };
  await saveSettings(patch);
  back("/admin/settings", "Settings saved.");
}

export async function addSuppression(form: FormData) {
  await requireAdmin();
  const email = str(form, "email").toLowerCase();
  if (email.includes("@")) await suppress(email, "manual");
  back("/admin/settings", `${email} won't be contacted.`);
}

export async function removeSuppression(form: FormData) {
  await requireAdmin();
  await q(`delete from suppressions where email = $1`, [str(form, "email")]);
  refresh();
}

// ── Testimonials ────────────────────────────────────────────────────────────

const TESTIMONIALS = "/admin/testimonials";

/** Has the site read the testimonials again, on every page that shows them. */
function republish() {
  updateTag(TESTIMONIALS_TAG);
  for (const [path, type] of TESTIMONIAL_PATHS) revalidatePath(path, type);
}

/** Reads and checks the fields of a testimonial form; sends the admin back with the reason if one is wrong. */
function testimonialFields(form: FormData) {
  // The site sets its own quotation mark, so one pair around the whole thing comes off. Marks inside are left alone.
  const pasted = str(form, "quote").replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n");
  const wrapped = /^["“”]\s*([^"“”]+?)\s*["“”]$/.exec(pasted);
  const quote = (wrapped ? wrapped[1] : pasted).trim();
  const name = str(form, "name");
  const role = str(form, "role");
  const company = str(form, "company");
  const project = str(form, "project");
  if (quote.length < 10) back(TESTIMONIALS, "Paste what the client said first. It needs at least a few words.", "err");
  if (quote.length > 1500) back(TESTIMONIALS, `That is ${quote.length} characters. Keep it under 1,500, or trim it to the strongest part.`, "err");
  if (!name) back(TESTIMONIALS, "Add the name of the person who said it.", "err");
  if (name.length > 80 || role.length > 120 || company.length > 80) back(TESTIMONIALS, "The name, role or company is too long.", "err");
  if (project && !PROJECTS.some((p) => p.slug === project)) back(TESTIMONIALS, "That project isn’t on the site.", "err");
  return { quote, name, role, company, project: project || null };
}

export async function addTestimonial(form: FormData) {
  await requireAdmin();
  const t = testimonialFields(form);
  const publish = str(form, "intent") === "publish";
  await q(
    `insert into testimonials (quote, name, role, company, project, published, position)
     values ($1, $2, $3, $4, $5, $6, (select coalesce(max(position), 0) + 1 from testimonials))`,
    [t.quote, t.name, t.role, t.company, t.project, publish],
  );
  republish();
  back(TESTIMONIALS, publish ? `${t.name}’s testimonial is on the site.` : `${t.name}’s testimonial is saved, and hidden until you publish it.`);
}

/** Saves the edits to one testimonial; whether it is on the site stays as it was. */
export async function saveTestimonial(form: FormData) {
  await requireAdmin();
  const t = testimonialFields(form);
  const [row] = await q<{ published: boolean }>(
    `update testimonials set quote = $2, name = $3, role = $4, company = $5, project = $6, updated_at = now() where id = $1 returning published`,
    [str(form, "id"), t.quote, t.name, t.role, t.company, t.project],
  );
  if (!row) back(TESTIMONIALS, "That testimonial is no longer in the list.", "err");
  republish();
  back(TESTIMONIALS, row.published ? "Saved. The site shows the new wording." : "Saved. It is still hidden.");
}

/** Puts one testimonial on the site, or takes it off again without deleting it. */
export async function showTestimonial(form: FormData) {
  await requireAdmin();
  const publish = str(form, "intent") === "publish";
  const [row] = await q<{ name: string }>(`update testimonials set published = $2, updated_at = now() where id = $1 returning name`, [str(form, "id"), publish]);
  if (!row) back(TESTIMONIALS, "That testimonial is no longer in the list.", "err");
  republish();
  back(TESTIMONIALS, publish ? `${row.name}’s testimonial is on the site.` : `${row.name}’s testimonial is hidden. It is still saved here.`);
}

/** Moves a testimonial one place up or down the order the site shows them in. */
export async function moveTestimonial(form: FormData) {
  await requireAdmin();
  const id = str(form, "id");
  const step = str(form, "intent") === "up" ? -1 : 1;
  const order = (await q<{ id: string }>(`select id::text as id from testimonials order by position, id`)).map((r) => r.id);
  const from = order.indexOf(id);
  const to = from + step;
  if (from < 0 || to < 0 || to >= order.length) back(TESTIMONIALS, "It is already at that end of the list.");
  [order[from], order[to]] = [order[to], order[from]];
  await q(
    `update testimonials t set position = v.pos::int
     from unnest(string_to_array($1, ',')::bigint[]) with ordinality as v(id, pos) where t.id = v.id`,
    [order.join(",")],
  );
  republish();
  back(TESTIMONIALS, "Order changed.");
}

export async function deleteTestimonial(form: FormData) {
  await requireAdmin();
  await q(`delete from testimonials where id = $1`, [str(form, "id")]);
  republish();
  back(TESTIMONIALS, "Testimonial deleted.");
}
