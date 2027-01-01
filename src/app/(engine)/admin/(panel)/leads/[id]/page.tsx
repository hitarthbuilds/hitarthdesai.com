import Link from "next/link";
import { notFound } from "next/navigation";
import { q } from "@/lib/engine/db";
import { composeText, senderAddress } from "@/lib/engine/mailer";
import { getSettings, type Settings } from "@/lib/engine/settings";
import { SOURCE_NAMES } from "@/lib/engine/sources";
import type { Email, Lead } from "@/lib/engine/store";
import { addPayment, markLeadReplied, removePayment, rescoreLead, saveLead, skipLead, suppressLead, voteLead } from "../../../actions";
import { Submit } from "../../../client";
import { Avatar, Flash, MailCheck, Score, StatusPill, ago, rupees, when } from "../../../ui";

export const metadata = { title: "Company" };

const STEP_NAMES = ["First email", "Follow-up 1", "Follow-up 2"];
const FINAL = ["replied", "bounced", "unsubscribed", "suppressed"];
const isLater = (value: string) => /infinity/i.test(String(value)) || !Number.isFinite(new Date(value).getTime());

/** A few words on where this company stands, and the tone to show them in. */
function standing(lead: Lead, emails: Email[], settings: Settings): [string, string] {
  const sent = emails.filter((e) => e.status === "sent");
  const next = emails.find((e) => e.status === "scheduled" && !isLater(e.send_after));
  switch (lead.status) {
    case "new":
      return ["The AI hasn’t read this post yet.", ""];
    case "low_fit":
      return [`Not a good fit${lead.score != null ? ` (${lead.score}/100)` : ""}. It won’t be emailed unless you send one yourself.`, ""];
    case "filtered":
      return [`Skipped automatically: ${lead.reason ?? "it didn’t pass the filters."}`, ""];
    case "duplicate":
      return ["Another post from this company is already in the list.", ""];
    case "skipped":
      return ["You skipped this company.", ""];
    case "no_contact":
      return ["Good fit, no address found. Add one and press Save and send.", "notice-warn"];
    case "ready":
      return settings.autoQueue ? ["Ready. It gets lined up on the next run.", ""] : ["Ready and waiting for your OK.", ""];
    case "queued":
      return settings.paused ? ["Lined up, but sending is off.", "notice-warn"] : ["Lined up for the next sending window.", ""];
    case "contacted":
      return [`Emailed ${when(sent[0]?.sent_at)}.${next ? ` Next follow-up ${when(next.send_after)}.` : ""}`, "notice-ok"];
    case "done":
      return ["The whole sequence went out. No reply.", ""];
    case "replied":
      return ["They replied. Answer from Gmail.", "notice-ok"];
    case "bad_email":
      return [`${lead.contact_email ?? "The address"} can’t receive email: ${lead.email_check_note ?? "the check failed."} Add another and press Save and send.`, "notice-bad"];
    case "bounced":
      return ["The email bounced. This address won’t be used again.", "notice-bad"];
    case "unsubscribed":
      return ["They unsubscribed.", "notice-bad"];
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
    q<{ id: string; amount: number; retainer: boolean; paid_at: string }>(`select id, amount, retainer, paid_at from payments where lead_id = $1 order by paid_at desc`, [id]),
  ]);
  if (!lead) notFound();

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
      <p className="adm-back">
        <Link href="/admin/leads">← Companies</Link>
      </p>
      <header className="lead-head">
        <Avatar name={lead.company} big />
        <div className="lead-name">
          <h1>{lead.company}</h1>
          <p>{[lead.role ?? "Role not stated", lead.location].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="lead-state">
          <StatusPill status={lead.status} />
          <Score score={lead.score} big />
        </div>
      </header>

      <div className="stack">
        <Flash ok={ok} err={err} />
        <div className={`notice ${tone}`}>{sentence}</div>

        <div className="split">
          <div className="stack">
            <section className="card">
              <h2>{emails.length ? "The email" : "Write an email"}</h2>
              <form action={saveLead}>
                <input type="hidden" name="id" value={lead.id} />
                <label htmlFor="contact_email">Send to</label>
                <input id="contact_email" name="contact_email" type="email" defaultValue={to} list="found-emails" readOnly={firstSent} placeholder="name@company.com" />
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
                        <small>{sent ? `sent ${when(email?.sent_at)}` : step === 0 ? "" : `${settings.followUpDays[step - 1]} days later, if no reply`}</small>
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

                <div className="btn-row form-end">
                  {canSend && (
                    <Submit className="btn btn-go" name="intent" value="queue" busy="Lining it up…" title="Saves it and lines it up for the next sending window">
                      Save and send
                    </Submit>
                  )}
                  <Submit className="btn" name="intent" value="save" busy="Saving…">
                    Save changes
                  </Submit>
                </div>
              </form>
            </section>

            {emails.length > 0 && (
              <details className="card">
                <summary>See it as they’ll get it</summary>
                <div className="stack fold">
                  {emails
                    .filter((e) => e.step < steps)
                    .map((e) => (
                      <div key={e.id}>
                        <div className="mail-tag">
                          <strong className="small">{STEP_NAMES[e.step]}</strong>
                        </div>
                        <div className="mail">
                          <div className="mail-head">
                            <div>
                              <span>From</span>Hitarth Desai &lt;{senderAddress() || "your Gmail"}&gt;
                            </div>
                            <div>
                              <span>To</span>
                              {e.to_email || to || <em>no address yet</em>}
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
              </details>
            )}

            <details className="card">
              <summary>The job post</summary>
              <div className="pre fold">{lead.description}</div>
            </details>
          </div>

          <aside className="stack">
            <section className="card">
              <h2>Do</h2>
              <div className="btn-col">
                {["queued", "contacted", "done"].includes(lead.status) && (
                  <form action={markLeadReplied}>
                    <input type="hidden" name="id" value={lead.id} />
                    <Submit className="btn" busy="Saving…" title="Stops the follow-ups">
                      They replied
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
                <form action={voteLead} className="btn-pair">
                  <input type="hidden" name="id" value={lead.id} />
                  <Submit className={`btn ${lead.vote === 1 ? "btn-primary" : ""}`} name="vote" value="up" busy="Saving…" title="Go after posts like this one first">
                    More like this
                  </Submit>
                  <Submit className={`btn ${lead.vote === -1 ? "btn-primary" : ""}`} name="vote" value="down" busy="Saving…" title="Put posts like this one last">
                    Fewer
                  </Submit>
                </form>
                {!FINAL.includes(lead.status) && lead.status !== "skipped" && (
                  <form action={skipLead}>
                    <input type="hidden" name="id" value={lead.id} />
                    <Submit className="btn" busy="Skipping…" title="Cancels anything scheduled for this company">
                      Skip this company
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

            <section className="card">
              <h2>They paid</h2>
              <form action={addPayment} className="pay-form">
                <input type="hidden" name="id" value={lead.id} />
                <input type="text" inputMode="numeric" name="amount" aria-label="Amount in rupees" placeholder="Amount in ₹" required />
                <label className="check">
                  <input type="checkbox" name="retainer" />
                  <span>Monthly retainer</span>
                </label>
                <Submit className="btn btn-primary" busy="Adding…">
                  Add payment
                </Submit>
              </form>
              {payments.length > 0 && (
                <ul className="rows small pay-list">
                  {payments.map((p) => (
                    <li key={p.id}>
                      <span className="grow">
                        <strong>{rupees(p.amount)}</strong> {p.retainer && <span className="pill pill-good">Retainer</span>} <span className="muted">{when(p.paid_at)}</span>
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

            <section className="card">
              <h2>Sequence</h2>
              {emails.length === 0 ? (
                <p className="empty">No emails written yet.</p>
              ) : (
                <ol className="timeline">
                  {Array.from({ length: steps }, (_, step) => {
                    const e = byStep(step);
                    const text = !e
                      ? "Not written"
                      : e.status === "sent"
                        ? `Sent ${when(e.sent_at)}`
                        : e.status === "scheduled"
                          ? isLater(e.send_after)
                            ? step === 0
                              ? "Next sending window"
                              : `${settings.followUpDays[step - 1]} days later, if no reply`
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

            <section className="card">
              <h2>Why</h2>
              <p className="lead-why">{lead.score == null ? "Not checked yet." : lead.reason}</p>
              <ul className="rows small">
                <li>
                  <span className="muted">Post</span>
                  <span>
                    {source}, {ago(lead.posted_at ?? lead.created_at)}
                    {lead.url && (
                      <>
                        {" · "}
                        <a href={lead.url} target="_blank" rel="noreferrer">
                          open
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
                  <span className="muted">Email</span>
                  {lead.contact_email ? (
                    <span>
                      {lead.contact_email}
                      <MailCheck state={lead.email_check} note={lead.email_check_note} />
                    </span>
                  ) : (
                    <span className="muted">none found</span>
                  )}
                </li>
                <li>
                  <span className="muted">Based in</span>
                  <span>{lead.country ?? "not known"}</span>
                </li>
              </ul>
            </section>
          </aside>
        </div>
      </div>
    </>
  );
}
