"use server";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { login, logout, requireAdmin } from "@/lib/engine/auth";
import { q } from "@/lib/engine/db";
import { runEngine } from "@/lib/engine/engine";
import { FREE_MAIL } from "@/lib/engine/enrich";
import { gmailProblem, reportHealth } from "@/lib/engine/health";
import { gmailKey, gmailSetupProblem, sendEmail, senderAddress } from "@/lib/engine/mailer";
import { DEFAULTS, getSettings, saveSettings, type Settings } from "@/lib/engine/settings";
import { cancelScheduled, markReplied, queueLead, saveDrafts, setLeadStatus, suppress, type Lead } from "@/lib/engine/store";
import { checkEmail, saveCheck } from "@/lib/engine/verify";

const str = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
function back(path: string, message: string, tone: "ok" | "err" = "ok"): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}${tone}=${encodeURIComponent(message)}`);
}

export async function signIn(form: FormData) {
  const result = await login(str(form, "password"));
  if (!result.ok) redirect(`/admin/login?err=${encodeURIComponent(result.error)}`);
  redirect("/admin");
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

export async function addPayment(form: FormData) {
  await requireAdmin();
  const id = str(form, "id");
  const amount = Number(str(form, "amount").replace(/[₹,\s]/g, ""));
  if (!Number.isFinite(amount) || amount < 1 || amount > 100_000_000) back(`/admin/leads/${id}`, "Enter the amount in rupees, e.g. 25000.", "err");
  await q(`insert into payments (lead_id, amount) values ($1, $2)`, [id, Math.round(amount)]);
  await markReplied(id);
  back(`/admin/leads/${id}`, "Added to this month’s income.");
}

export async function removePayment(form: FormData) {
  await requireAdmin();
  await q(`delete from payments where id = $1`, [str(form, "payment")]);
  back(`/admin/leads/${str(form, "id")}`, "Payment removed.");
}

/** Ticks off a project enquiry from the site's form. */
export async function finishEnquiry(form: FormData) {
  await requireAdmin();
  await q(`update enquiries set done = true where id = $1`, [str(form, "id")]);
  back("/admin", "Enquiry marked as answered.");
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
