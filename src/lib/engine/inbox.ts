import "server-only";
import { ImapFlow } from "imapflow";
import { q } from "./db";
import { reportHealth, signInProblem, stillRefused } from "./health";
import { mailKey, mailboxes, type Mailbox } from "./mailer";
import { getState, setState } from "./settings";
import { markReplied, suppress } from "./store";

/**
 * Reads new mail in each mailbox (IMAP, same app password as sending). A reply from a company
 * stops its sequence; a bounce puts the address on the do-not-contact list. Out-of-office replies
 * are ignored. Messages are only read, never moved or marked.
 */
type Cursor = { uidValidity: string; lastUid: number };

const AUTO_REPLY = /^(auto-replied|auto-generated)/i;
const OUT_OF_OFFICE = /(out of (the )?office|automatic reply|auto(matic)?[- ]?reply|away from (the )?office|on vacation|abwesenheit|absence)/i;
const BOUNCE_FROM = /^(mailer-daemon|postmaster)@/i;
const MESSAGE_IDS = /<[^<>\s@]+@[^<>\s]+>/g;

export async function scanInbox() {
  const found: string[] = [];
  const failed: string[] = [];
  for (const box of mailboxes()) {
    try {
      found.push(await scanMailbox(box));
    } catch (error) {
      failed.push(error instanceof Error ? error.message : String(error));
    }
  }
  if (failed.length) throw new Error([...found.filter(Boolean), ...failed].join(" "));
  return found.filter(Boolean).join(" ");
}

async function scanMailbox(box: Mailbox) {
  // A sign-in that was already refused isn't retried for a few hours; the dashboard shows why.
  if (await stillRefused(box.id, mailKey(box))) return "";
  const own = mailboxes().map((b) => b.user.toLowerCase());
  const stateKey = box.id === "gmail" ? "inbox" : `inbox:${box.id}`;
  const client = new ImapFlow({ host: box.imap, port: 993, secure: true, auth: { user: box.user, pass: box.pass }, logger: false });
  let replies = 0;
  let bounces = 0;
  try {
    await client.connect();
  } catch (error) {
    const problem = signInProblem(error, box);
    if (problem) await reportHealth(box.id, false, problem, { key: mailKey(box) });
    throw new Error(problem ?? (error instanceof Error ? error.message : String(error)));
  }
  await reportHealth(box.id, true);
  try {
    const lock = await client.getMailboxLock("INBOX", { readOnly: true });
    try {
      const mailbox = client.mailbox;
      const uidValidity = mailbox ? String(mailbox.uidValidity) : "";
      const cursor = await getState<Cursor>(stateKey);
      const fresh = !cursor || cursor.uidValidity !== uidValidity;
      const uids = fresh
        ? ((await client.search({ since: new Date(Date.now() - 14 * 86_400_000) }, { uid: true })) || [])
        : ((await client.search({ uid: `${cursor.lastUid + 1}:*` }, { uid: true })) || []).filter((uid) => uid > cursor.lastUid);
      let lastUid = fresh ? 0 : cursor.lastUid;

      for (const uid of uids.slice(0, 200)) {
        const message = await client.fetchOne(String(uid), { envelope: true, headers: ["auto-submitted", "x-autoreply", "in-reply-to", "references"], source: { maxLength: 120_000 } }, { uid: true });
        lastUid = Math.max(lastUid, uid);
        if (!message) continue;
        const from = message.envelope?.from?.[0]?.address?.toLowerCase() ?? "";
        const subject = message.envelope?.subject ?? "";
        const headers = message.headers?.toString("utf8") ?? "";
        const source = message.source?.toString("utf8") ?? "";
        if (own.includes(from)) continue;

        if (BOUNCE_FROM.test(from) || /delivery status notification|undeliverable|undelivered mail|returned to sender/i.test(subject)) {
          const ids = [...new Set(source.match(MESSAGE_IDS) ?? [])];
          const bounced = ids.length
            ? await q<{ to_email: string }>(`select to_email from emails where message_id = any($1::text[])`, [ids])
            : [];
          const recipient = source.match(/Final-Recipient:\s*rfc822;\s*([^\s]+)/i)?.[1];
          const addresses = new Set([...bounced.map((e) => e.to_email), ...(recipient ? [recipient] : [])]);
          for (const address of addresses) {
            const known = await q(`select 1 from emails where lower(to_email) = lower($1) and status = 'sent' limit 1`, [address]);
            if (known.length) {
              await suppress(address, "bounced");
              bounces++;
            }
          }
          continue;
        }
        if (AUTO_REPLY.test(headers.match(/auto-submitted:\s*(.+)/i)?.[1] ?? "") || /x-autoreply/i.test(headers) || OUT_OF_OFFICE.test(subject)) continue;

        // A reply: threaded to one of our emails, or from the address or domain we wrote to.
        const refs = [...new Set(headers.match(MESSAGE_IDS) ?? [])];
        const domain = from.split("@")[1] ?? "";
        const leads = await q<{ lead_id: string }>(
          `select distinct e.lead_id from emails e join leads l on l.id = e.lead_id
           where e.status = 'sent' and l.status in ('contacted', 'done', 'queued')
             and (e.message_id = any($1::text[]) or lower(e.to_email) = $2 or (l.domain is not null and (l.domain = $3 or $3 like ('%.' || l.domain))))`,
          [refs, from, domain],
        );
        for (const lead of leads) {
          await markReplied(lead.lead_id);
          replies++;
        }
      }
      await setState(stateKey, { uidValidity, lastUid } satisfies Cursor);
    } finally {
      lock.release();
    }
  } finally {
    await client.logout().catch(() => client.close());
  }
  const parts = [
    replies && `${replies} repl${replies === 1 ? "y" : "ies"} (their follow-ups are cancelled)`,
    bounces && `${bounces} bounced address${bounces === 1 ? "" : "es"} (won’t be emailed again)`,
  ].filter(Boolean);
  return parts.length ? `Spotted ${parts.join(" and ")}.` : "";
}
