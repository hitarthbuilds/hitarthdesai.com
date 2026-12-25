import Link from "next/link";
import { notFound } from "next/navigation";
import { q } from "@/lib/engine/db";
import { composeText, senderAddress } from "@/lib/engine/mailer";
import { explainLead } from "@/lib/engine/ranker";
import { getSettings, type Settings } from "@/lib/engine/settings";
import { SOURCE_NAMES } from "@/lib/engine/sources";
import type { Email, Lead } from "@/lib/engine/store";
import { addPayment, markLeadReplied, removePayment, rescoreLead, saveLead, skipLead, suppressLead, voteLead } from "../../../actions";
import { Submit } from "../../../client";
import { FitPill, Flash, MailCheck, StatusPill, ago, rupees, when } from "../../../ui";

export const metadata = { title: "Company" };

const STEP_NAMES = ["First email", "Follow-up 1", "Follow-up 2"];
const FINAL = ["replied", "bounced", "unsubscribed", "suppressed"];
const isLater = (value: string) => /infinity/i.test(String(value)) || !Number.isFinite(new Date(value).getTime());

/** One sentence on where this company stands, and the tone to show it in. */
function standing(lead: Lead, emails: Email[], settings: Settings): [string, string] {
  const sent = emails.filter((e) => e.status === "sent");
  const next = emails.find((e) => e.status === "scheduled" && !isLater(e.send_after));
  switch (lead.status) {
    case "new":
      return ["Not checked yet. The AI will read this post on one of the next runs.", ""];
    case "low_fit":
      return [`Not a good fit${lead.score != null ? ` (${lead.score}/100)` : ""}, so it won’t be emailed. You can still write and send an email yourself below.`, ""];
    case "filtered":
      return [`Skipped automatically: ${lead.reason ?? "it didn’t pass the filters."}`, ""];
    case "duplicate":
      return ["Another post from this company is already in the list, so this one is set aside.", ""];
    case "skipped":
      return ["You skipped this company. Press Save and send below if you change your mind.", ""];
    case "no_contact":
      return ["Good fit, but no email address was found. If you can find one (their website, LinkedIn, the job post), add it below and press Save and send.", "notice-warn"];
    case "ready":
      return settings.autoQueue
        ? ["The email is ready. It gets lined up on the next run (within 15 minutes).", ""]
        : ["The email is ready and waiting for your OK. Read it below, then press Save and send.", ""];
    case "queued":
      return settings.paused
        ? ["Lined up, but sending is off. Turn sending on from Home and it goes out in the next window.", "notice-warn"]
        : ["Lined up. It goes out in the next sending window.", ""];
    case "contacted":
      return [
        `Emailed ${when(sent[0]?.sent_at)}.${next ? ` Next follow-up ${when(next.send_after)}, unless they reply first.` : ""}`,
        "notice-ok",
      ];
    case "done":
      return ["Every email in the sequence went out and they haven’t replied. Nothing more will be sent.", ""];
    case "replied":
      return ["They replied. Follow-ups are cancelled; answer them from your Gmail inbox.", "notice-ok"];
    case "bad_email":
      return [
        `Good fit, but ${lead.contact_email ?? "the address"} can’t receive email: ${lead.email_check_note ?? "the check failed."} Nothing will be sent to it. If you find another address, add it below and press Save and send.`,
        "notice-bad",
      ];
    case "bounced":
      return ["The email bounced, so this address doesn’t work. It won’t be used again.", "notice-bad"];
    case "unsubscribed":
      return ["They unsubscribed. They won’t be contacted again.", "notice-bad"];
    case "suppressed":
      return ["This address is on your do-not-contact list.", "notice-bad"];
    default:
      return [lead.reason ?? "Something went wrong with this one. Try Check again.", "notice-bad"];
  }
}

export default async function LeadPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const { id } = await params;
  const { ok, err } = await searchParams;
  if (!/^\d+$/.test(id)) notFound();
  const [[lead], emails, settings, payments] = await Promise.all([
    q<Lead>(`select * from leads where id = $1`, [id]),
    q<Email>(`select * from emails where lead_id = $1 order by step`, [id]),
    getSettings(),
    q<{ id: string; amount: number; paid_at: string }>(`select id, amount, paid_at from payments where lead_id = $1 order by paid_at desc`, [id]),
  ]);
  if (!lead) notFound();
  const learned = await explainLead(lead);

  const steps = 1 + settings.followUpDays.length;
  const byStep = (step: number) => emails.find((e) => e.step === step);
  const firstSent = byStep(0)?.status === "sent";
  const subject = byStep(0)?.subject ?? "";
  const canSend = !["queued", "contacted", "done", ...FINAL].includes(lead.status);
  const [sentence, tone] = standing(lead, emails, settings);
  const to = lead.contact_email ?? "";
  const source = SOURCE_NAMES[lead.source as keyof typeof SOURCE_NAMES] ?? lead.source;

  return (
    <>
      <p className="small" style={{ marginBottom: 12 }}>
        <Link href="/admin/leads">← Companies</Link>
      </p>
      <div className="adm-intro" style={{ display: "flex", justifyContent: "space-between", gap: 16, alignItems: "flex-start", flexWrap: "wrap" }}>
        <div>
          <h1>{lead.company}</h1>
          <p>{[lead.role ?? "Role not stated", lead.location].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="btn-row">
          {lead.score != null && <FitPill score={lead.score} />}
          <StatusPill status={lead.status} />
        </div>
      </div>

      <div className="stack">
        <Flash ok={ok} err={err} />
        <div className={`notice ${tone}`}>{sentence}</div>

        <div className="grid2">
          <section className="card">
            <h2>What the AI thought</h2>
            <p style={{ margin: "6px 0 14px", color: "var(--ink2)" }}>{lead.score == null ? "Not checked yet." : lead.reason}</p>
            <ul className="rows small">
              <li>
                <span className="muted">Learned ranking</span>
                <span style={{ textAlign: "right" }}>{learned}</span>
              </li>
              <li>
                <span className="muted">Seen on</span>
                <span>
                  {source}, posted {ago(lead.posted_at ?? lead.created_at)}
                  {lead.url && (
                    <>
                      {" · "}
                      <a href={lead.url} target="_blank" rel="noreferrer">
                        open the post
                      </a>
                    </>
                  )}
                </span>
              </li>
              <li>
                <span className="muted">Website</span>
                {lead.company_url ? (
                  <a href={lead.company_url} target="_blank" rel="noreferrer">
                    {lead.domain ?? lead.company_url}
                  </a>
                ) : (
                  <span className="muted">not found</span>
                )}
              </li>
              <li>
                <span className="muted">Email to</span>
                {lead.contact_email ? (
                  <span>
                    {lead.contact_email}
                    <MailCheck state={lead.email_check} note={lead.email_check_note} />
                    {lead.email_check_note && <span className="muted"> · {lead.email_check_note}</span>}
                  </span>
                ) : (
                  <span className="muted">none found</span>
                )}
              </li>
              <li>
                <span className="muted">Based in</span>
                <span>{lead.country ?? "not known yet"}</span>
              </li>
              <li>
                <span className="muted">Addresses found</span>
                <span style={{ textAlign: "right" }}>{lead.found_emails.length ? lead.found_emails.join(", ") : "none"}</span>
              </li>
            </ul>
          </section>

          <section className="card">
            <h2>Emails to them</h2>
            {emails.length === 0 ? (
              <p className="empty">No emails written yet{lead.status === "new" ? "; the AI writes them when it checks this post." : "."}</p>
            ) : (
              <ol className="timeline" style={{ marginTop: 10 }}>
                {Array.from({ length: steps }, (_, step) => {
                  const e = byStep(step);
                  const text = !e
                    ? "Not written"
                    : e.status === "sent"
                      ? `Sent ${when(e.sent_at)}`
                      : e.status === "scheduled"
                        ? isLater(e.send_after)
                          ? step === 0
                            ? "Goes out in the next sending window"
                            : `${settings.followUpDays[step - 1]} days after the one before, if they haven’t replied`
                          : `Goes out ${when(e.send_after)}`
                        : e.status === "failed"
                          ? `Failed: ${e.error ?? "unknown error"}`
                          : e.status === "cancelled"
                            ? "Cancelled"
                            : "Draft, not sent";
                  return (
                    <li key={step}>
                      <i className={e?.status === "sent" ? "sent" : e?.status === "scheduled" ? "next" : ""} />
                      <div>
                        <strong>{STEP_NAMES[step]}</strong>
                        <div className="muted small">{text}</div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </div>

        {emails.length > 0 && (
          <section className="card">
            <div className="card-head">
              <h2>What they’ll get</h2>
              <p>Exactly as sent, including your signature and the unsubscribe line.</p>
            </div>
            <div className="stack">
              {emails
                .filter((e) => e.step < steps)
                .map((e) => (
                  <div key={e.id}>
                    <div className="mail-tag">
                      <strong className="small">{STEP_NAMES[e.step]}</strong>
                      <span className="small muted">{e.step > 0 ? "Sent as a reply in the same thread" : ""}</span>
                    </div>
                    <div className="mail">
                      <div className="mail-head">
                        <div>
                          <span>From</span>Hitarth Desai &lt;{senderAddress() || "your Gmail"}&gt;
                        </div>
                        <div>
                          <span>To</span>
                          {e.to_email || to || <em className="muted">no address yet</em>}
                        </div>
                        <div>
                          <span>Subject</span>
                          {e.step > 0 ? `Re: ${subject}` : subject}
                        </div>
                      </div>
                      <div className="mail-body">{composeText(settings, e.to_email || to || "them@company.com", e.body)}</div>
                    </div>
                  </div>
                ))}
            </div>
          </section>
        )}

        <details className="card" open={lead.status === "no_contact" || lead.status === "bad_email" || emails.length === 0 || lead.status === "ready"}>
          <summary>{emails.length ? "Edit the email or the address" : "Write an email yourself"}</summary>
          <form action={saveLead} style={{ marginTop: 6 }}>
            <input type="hidden" name="id" value={lead.id} />
            <label htmlFor="contact_email">Send to</label>
            <input id="contact_email" name="contact_email" type="email" defaultValue={to} list="found-emails" readOnly={firstSent} placeholder="name@company.com" />
            <p className="hint">Use an address the company published. It’s checked when you save: the domain must exist and receive email. Leave it empty if you don’t have one.</p>
            <datalist id="found-emails">
              {lead.found_emails.map((e) => (
                <option key={e} value={e} />
              ))}
            </datalist>

            <label htmlFor="subject">Subject</label>
            <input id="subject" name="subject" type="text" defaultValue={subject} readOnly={firstSent} />

            {Array.from({ length: steps }, (_, step) => {
              const email = byStep(step);
              const sent = email?.status === "sent";
              return (
                <div key={step}>
                  <label htmlFor={`body${step}`}>
                    {STEP_NAMES[step]}{" "}
                    <small>
                      {sent
                        ? `(sent ${when(email?.sent_at)}, can’t be changed)`
                        : step === 0
                          ? "(your signature and the unsubscribe line are added below it)"
                          : `(sent ${settings.followUpDays[step - 1]} days after the one before, only if they haven’t replied; leave empty to skip)`}
                    </small>
                  </label>
                  {sent ? (
                    <>
                      <div className="pre">{email?.body}</div>
                      <input type="hidden" name={`body${step}`} value={email?.body ?? ""} />
                    </>
                  ) : (
                    <textarea id={`body${step}`} name={`body${step}`} defaultValue={email?.body ?? ""} rows={step === 0 ? 9 : 5} />
                  )}
                </div>
              );
            })}

            <div className="btn-row" style={{ marginTop: 16 }}>
              {canSend && (
                <Submit className="btn btn-go" name="intent" value="queue" busy="Lining it up…">
                  Save and send
                </Submit>
              )}
              <Submit className="btn" name="intent" value="save" busy="Saving…">
                Save changes
              </Submit>
            </div>
            {canSend && (
              <p className="hint" style={{ marginTop: 8 }}>
                “Save and send” lines it up for the next sending window{settings.paused ? " (sending is off right now, so it waits until you turn it on)" : ""}.
              </p>
            )}
          </form>
        </details>

        <div className="grid2">
          <section className="card">
            <h2>Want more like this?</h2>
            <p className="small muted">Teaches the ranking which posts to go after first. It doesn’t change this company’s emails.</p>
            <form action={voteLead} className="btn-row" style={{ marginTop: 10 }}>
              <input type="hidden" name="id" value={lead.id} />
              <Submit className={`btn ${lead.vote === 1 ? "btn-go" : ""}`} name="vote" value="up" busy="Saving…">
                More like this
              </Submit>
              <Submit className={`btn ${lead.vote === -1 ? "btn-primary" : ""}`} name="vote" value="down" busy="Saving…">
                Fewer like this
              </Submit>
            </form>
          </section>
          <section className="card">
            <h2>Did they pay you?</h2>
            <p className="small muted">Counts towards your monthly goal, stops follow-ups, and is the strongest signal for the ranking.</p>
            <form action={addPayment} className="btn-row" style={{ marginTop: 10 }}>
              <input type="hidden" name="id" value={lead.id} />
              <input type="text" inputMode="numeric" name="amount" aria-label="Amount in rupees" placeholder="Amount in ₹" required style={{ width: 150 }} />
              <Submit className="btn" busy="Adding…">
                Add payment
              </Submit>
            </form>
            {payments.length > 0 && (
              <ul className="rows small" style={{ marginTop: 8 }}>
                {payments.map((p) => (
                  <li key={p.id}>
                    <span>
                      <strong>{rupees(p.amount)}</strong> <span className="muted">{when(p.paid_at)}</span>
                    </span>
                    <form action={removePayment}>
                      <input type="hidden" name="id" value={lead.id} />
                      <input type="hidden" name="payment" value={p.id} />
                      <Submit className="btn btn-quiet btn-danger" busy="Removing…">
                        Remove
                      </Submit>
                    </form>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <section className="card">
          <h2>Other actions</h2>
          <div className="btn-row" style={{ marginTop: 10 }}>
            {["queued", "contacted", "done"].includes(lead.status) && (
              <form action={markLeadReplied}>
                <input type="hidden" name="id" value={lead.id} />
                <Submit className="btn" busy="Saving…" title="Stops the follow-ups">
                  They replied
                </Submit>
              </form>
            )}
            {!FINAL.includes(lead.status) && lead.status !== "skipped" && (
              <form action={skipLead}>
                <input type="hidden" name="id" value={lead.id} />
                <Submit className="btn" busy="Skipping…" title="Cancels anything scheduled for this company">
                  Skip this company
                </Submit>
              </form>
            )}
            {!["queued", "contacted", "done", ...FINAL].includes(lead.status) && (
              <form action={rescoreLead}>
                <input type="hidden" name="id" value={lead.id} />
                <Submit className="btn" busy="Saving…" title="The AI reads the post again and rewrites the emails">
                  Check again
                </Submit>
              </form>
            )}
            {lead.contact_email && !FINAL.includes(lead.status) && (
              <form action={suppressLead}>
                <input type="hidden" name="id" value={lead.id} />
                <Submit className="btn btn-danger" busy="Saving…">
                  Never email this address
                </Submit>
              </form>
            )}
          </div>
        </section>

        <details className="card">
          <summary>The original job post</summary>
          <div className="pre" style={{ marginTop: 12 }}>
            {lead.description}
          </div>
        </details>
      </div>
    </>
  );
}
