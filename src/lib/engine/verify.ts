import "server-only";
import { resolve4, resolve6, resolveMx } from "node:dns/promises";
import { q } from "./db";

/**
 * Checks that an address can receive email before anything is sent to it: the address is well
 * formed, its domain exists, the domain has a mail server that resolves, and it isn't a throwaway
 * domain. Asking the mail server whether one exact mailbox exists needs outgoing port 25, which
 * Vercel, GitHub Actions and most home connections block, so that last step is covered after the
 * fact instead: a bounce puts the address on the do-not-contact list straight away (inbox.ts).
 */
export type EmailCheck = { state: "ok" | "bad" | "unknown"; note: string };

const SYNTAX = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i;
const DISPOSABLE =
  /(^|\.)(mailinator|guerrillamail|guerrillamailblock|10minutemail|temp-?mail|tempmailo|yopmail|trashmail|getnada|sharklasers|dispostable|maildrop|throwawaymail|fakeinbox|mintemail|mohmal|emailondeck|mailnesia|spamgourmet|moakt)\.[a-z.]+$/i;

const PROVIDERS: [RegExp, string][] = [
  [/google(mail)?\.com\.?$/i, "Google"],
  [/(outlook|protection\.outlook|office365)\.com\.?$/i, "Microsoft 365"],
  [/proton(mail)?\.ch\.?$/i, "Proton"],
  [/zoho\.(com|eu|in)\.?$/i, "Zoho"],
  [/fastmail\.com\.?$/i, "Fastmail"],
  [/icloud\.com\.?$/i, "iCloud"],
  [/yahoodns\.net\.?$/i, "Yahoo"],
];
const provider = (host: string) => PROVIDERS.find(([pattern]) => pattern.test(host))?.[1] ?? host.replace(/\.$/, "");

function withTimeout<T>(promise: Promise<T>, ms = 6_000) {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => setTimeout(() => reject(Object.assign(new Error("DNS timeout"), { code: "ETIMEOUT" })), ms)),
  ]);
}

async function resolves(host: string) {
  for (const lookup of [resolve4, resolve6]) {
    try {
      if ((await withTimeout(lookup(host))).length) return true;
    } catch {
      // try the next record type
    }
  }
  return false;
}

export async function checkEmail(email: string): Promise<EmailCheck> {
  const address = email.trim().toLowerCase();
  if (!SYNTAX.test(address)) return { state: "bad", note: "That isn’t a valid email address." };
  const domain = address.split("@")[1];
  if (DISPOSABLE.test(domain)) return { state: "bad", note: `${domain} is a throwaway email service.` };

  let records: { exchange: string; priority: number }[];
  try {
    records = await withTimeout(resolveMx(domain));
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === "ENOTFOUND") return { state: "bad", note: `${domain} doesn’t exist.` };
    if (code === "ENODATA") return { state: "bad", note: `${domain} has no mail server, so email sent there goes nowhere.` };
    return { state: "unknown", note: "Couldn’t look up their mail server just now." };
  }
  // A single "." record (RFC 7505) is a domain saying it never accepts email.
  const servers = records.filter((r) => r.exchange && r.exchange !== ".").sort((a, b) => a.priority - b.priority);
  if (!servers.length) return { state: "bad", note: `${domain} says it doesn’t accept email.` };
  for (const server of servers.slice(0, 3)) {
    if (await resolves(server.exchange)) return { state: "ok", note: `${domain} receives email (${provider(server.exchange)}).` };
  }
  return { state: "bad", note: `${domain}’s mail server can’t be reached.` };
}

/** Records a check on the lead, so the dashboard can show it. */
export async function saveCheck(leadId: string | number, check: EmailCheck) {
  if (check.state === "unknown") return;
  await q(`update leads set email_check = $2, email_check_note = $3, email_checked_at = now() where id = $1`, [leadId, check.state, check.note]);
}

/** Checks a lead's address, reusing a result from the last 7 days for the same address. */
export async function checkLeadEmail(leadId: string | number, email: string): Promise<EmailCheck> {
  const [row] = await q<{ contact_email: string | null; email_check: EmailCheck["state"] | null; email_check_note: string | null; fresh: boolean | null }>(
    `select contact_email, email_check, email_check_note, email_checked_at > now() - interval '7 days' as fresh from leads where id = $1`,
    [leadId],
  );
  if (row?.fresh && row.email_check && row.contact_email?.toLowerCase() === email.trim().toLowerCase()) {
    return { state: row.email_check, note: row.email_check_note ?? "" };
  }
  const check = await checkEmail(email);
  await saveCheck(leadId, check);
  return check;
}
