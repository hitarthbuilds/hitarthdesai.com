import Link from "next/link";
import { q } from "@/lib/engine/db";
import { aiProvider, badAnthropicKey } from "@/lib/engine/ai";
import { dailyLimit, inSendingWindow, sentInLastDay } from "@/lib/engine/engine";
import { getHealth } from "@/lib/engine/health";
import { domainAddress, mailSetupProblem, primaryMailbox, senderAddress } from "@/lib/engine/mailer";
import { rankerStatus } from "@/lib/engine/ranker";
import { getSettings, type Settings } from "@/lib/engine/settings";
import { addClientPayment, finishEnquiry, removePayment, runNow, sendTest, setPaused } from "../actions";
import { Submit } from "../client";
import { FitPill, Flash, MailCheck, StatusPill, ago, istHour, rupees, when } from "../ui";

export const metadata = { title: "Home" };
/** "Check now" runs the whole engine inside this page's server action. */
export const maxDuration = 300;

type Run = { id: string; started_at: string; summary: string | null; error: string | null };
const VERCEL_ENV = "https://vercel.com/hitarthbuilds-projects/hitarthdesai-forged/settings/environment-variables";
const ext = { target: "_blank", rel: "noreferrer" } as const;
type Upcoming = { lead_id: string; company: string; step: number; send_after: string };
type Fit = {
  id: string;
  company: string;
  score: number;
  status: string;
  reason: string | null;
  contact_email: string | null;
  email_check: string | null;
  email_check_note: string | null;
  subject: string | null;
};
const STEP = ["First email", "Follow-up 1", "Follow-up 2"];

function nextWindow(settings: Settings) {
  const start = new Date();
  start.setUTCMinutes(0, 0, 0);
  for (let i = 1; i < 24 * 8; i++) {
    const t = new Date(start.getTime() + i * 3_600_000);
    if (inSendingWindow(settings, t)) return t;
  }
  return null;
}

export default async function Home({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const { ok, err } = await searchParams;
  const [settings, [n], sentToday, runs, replies, upcoming, [{ drafts }], aiHealth, gmailHealth, fits, [income], ranker, enquiries, limit, payments] = await Promise.all([
    getSettings(),
    q<Record<string, number>>(
      `select count(*)::int as found,
              count(*) filter (where qualified_at is not null)::int as checked,
              count(*) filter (where status in ('ready', 'queued', 'no_contact', 'contacted', 'done', 'replied', 'bounced', 'unsubscribed'))::int as good,
              count(*) filter (where contact_email is not null and status in ('ready', 'queued', 'contacted', 'done', 'replied', 'bounced', 'unsubscribed'))::int as with_email,
              count(*) filter (where status in ('contacted', 'done', 'replied', 'bounced', 'unsubscribed'))::int as emailed,
              count(*) filter (where status = 'replied')::int as replied,
              count(*) filter (where status = 'ready')::int as ready,
              count(*) filter (where status = 'no_contact')::int as no_email,
              count(*) filter (where status = 'new')::int as unchecked
       from leads`,
    ),
    sentInLastDay(),
    q<Run>(`select id, started_at, summary, error from runs where coalesce(summary, '') <> '' or error is not null order by started_at desc limit 10`),
    q<{ id: string; company: string; contact_email: string | null; updated_at: string }>(
      `select id, company, contact_email, updated_at from leads where status = 'replied' order by updated_at desc limit 6`,
    ),
    q<Upcoming>(
      `select e.lead_id, l.company, e.step, e.send_after from emails e join leads l on l.id = e.lead_id
       where e.status = 'scheduled' and e.send_after < 'infinity' and l.status in ('queued', 'contacted')
       order by e.send_after limit 6`,
    ),
    q<{ drafts: number }>(`select count(*)::int as drafts from emails`),
    getHealth("ai"),
    getHealth(primaryMailbox()?.id ?? "gmail"),
    q<Fit>(
      `select l.id, l.company, l.score, l.status, l.reason, l.contact_email, l.email_check, l.email_check_note, e.subject
       from leads l left join emails e on e.lead_id = l.id and e.step = 0
       where l.qualified_at is not null and l.status in ('ready', 'queued', 'no_contact', 'bad_email', 'contacted', 'done', 'replied')
       order by l.qualified_at desc
       limit 6`,
    ),
    q<{ month: number; total: number; clients: number }>(
      `select coalesce(sum(amount) filter (where date_trunc('month', paid_at at time zone 'Asia/Kolkata') = date_trunc('month', now() at time zone 'Asia/Kolkata')), 0)::float8 as month,
              coalesce(sum(amount), 0)::float8 as total,
              count(distinct coalesce(lead_id::text, lower(client)))::int as clients
       from payments`,
    ),
    rankerStatus(),
    q<{ id: string; name: string; email: string; message: string; budget: string | null; country: string | null; page: string | null; created_at: string }>(
      `select * from enquiries where not done order by created_at desc limit 20`,
    ),
    getSettings().then(dailyLimit),
    q<{ id: string; who: string; amount: number; paid_at: string }>(
      `select p.id, coalesce(p.client, l.company, 'Client') as who, p.amount, p.paid_at
       from payments p left join leads l on l.id = p.lead_id order by p.paid_at desc limit 8`,
    ),
  ]);

  const remaining = Math.max(0, settings.monthlyGoal - income.month);
  const perClient = income.clients ? income.total / income.clients : 25_000;
  const clientsNeeded = Math.ceil(remaining / perClient);

  const sender = senderAddress() || "your mailbox";
  const box = primaryMailbox();
  // Gmail doing the sending while hitarth@hitarthdesai.com waits for its password.
  const waiting = box?.id !== "domain" && domainAddress() ? domainAddress() : null;
  const claude = aiProvider() === "claude";
  const aiProblem = aiHealth && !aiHealth.ok ? aiHealth : null;
  const gmailSetup = mailSetupProblem();
  const gmailProblem = gmailSetup ?? (gmailHealth && !gmailHealth.ok ? gmailHealth.message : null);
  const gmail = !gmailProblem;
  const open = inSendingWindow(settings);
  const next = open ? null : nextWindow(settings);
  const hours = `${istHour(settings.windowStartUtc)} and ${istHour(settings.windowEndUtc)}`;
  const setup = [
    {
      done: !aiProblem || !claude,
      title: "AI reads the job posts and writes your emails.",
      body: (
        <>
          {aiProblem && (
            <span className="bad-text">
              {aiProblem.message}
              {aiProblem.link && (
                <>
                  {" "}
                  <a href={aiProblem.link} {...ext}>
                    Fix it
                  </a>
                  .
                </>
              )}{" "}
            </span>
          )}
          {claude ? (
            "Using Claude with your Anthropic key, including web searches for addresses a post doesn’t give."
          ) : (
            <>
              Using a free AI (Pollinations). No key or card needed; it reads about one post a minute, up to {settings.draftsPerDay} a day.
              {badAnthropicKey() && " The ANTHROPIC_API_KEY in Vercel isn’t an Anthropic key (those start with sk-ant-), so it’s ignored."} Optional
              later: an Anthropic key in Vercel as <code>ANTHROPIC_API_KEY</code> switches to Claude for better emails.
            </>
          )}
        </>
      ),
    },
    {
      done: gmail,
      title: `Connect your mailbox. Emails go out from ${sender}.`,
      body: gmail ? (
        "Connected. Replies and bounces are read from the same inbox."
      ) : (
        <>
          <span className="bad-text">{gmailProblem}</span>{" "}
          {box?.id === "domain" ? null : (
            <>
          To fix it: turn on{" "}
          <a href="https://myaccount.google.com/signinoptions/twosv" {...ext}>
            2-Step Verification
          </a>{" "}
          for {sender}, create an{" "}
          <a href="https://myaccount.google.com/apppasswords" {...ext}>
            app password
          </a>{" "}
          (any name, e.g. “website”), then in{" "}
          <a href={VERCEL_ENV} {...ext}>
            Vercel’s environment variables
          </a>{" "}
          edit <code>GMAIL_APP_PASSWORD</code>, paste the 16 letters, save, and redeploy.
            </>
          )}
        </>
      ),
      action: gmail ? (
        <form action={sendTest}>
          <Submit className="btn" busy="Sending…">
            Send me a test email
          </Submit>
        </form>
      ) : null,
    },
    {
      done: drafts > 0,
      title: "Read a few of the emails it wrote.",
      body: "Open Good fits and read what it would send. Edit any of them, or change what it says about you in Settings → Your offer.",
      action: drafts > 0 ? (
        <Link className="btn" href="/admin/leads?group=good">
          See good fits
        </Link>
      ) : null,
    },
    {
      done: !settings.paused,
      title: "Turn sending on.",
      body: `It starts slowly: at most ${settings.perRun} emails every 15 minutes and ${settings.dailyCap} a day.`,
    },
  ];
  const setupLeft = setup.filter((s) => !s.done).length;

  const funnel = [
    { n: n.found, title: "Found", text: "job posts from 5 job boards", href: "/admin/leads" },
    { n: n.checked, title: "Checked", text: "the AI read them against your résumé", href: "/admin/leads?group=notfit" },
    { n: n.good, title: "Good fit", text: `scored ${settings.minScore}+ out of 100`, href: "/admin/leads?group=good" },
    { n: n.with_email, title: "Email found", text: "an address they published", href: "/admin/leads?group=good" },
    { n: n.emailed, title: "Emailed", text: "first email sent", href: "/admin/leads?group=emailed" },
    { n: n.replied, title: "Replied", text: "they wrote back", href: "/admin/leads?group=replied", hot: n.replied > 0 },
  ];

  return (
    <>
      <div className="adm-intro">
        <h1>Client outreach</h1>
        <p>
          Finds companies outside India that are hiring developers for websites, SaaS, apps or AI, has an AI write each one a short email from you, and sends it from {sender}. When
          someone replies, it stops following up and the reply is in your inbox.
        </p>
      </div>

      <div className="stack">
        <Flash ok={ok} err={err} />

        {waiting && (
          <div className="notice">
            <strong>{waiting} is almost ready.</strong> Emails still go out from {sender}. In{" "}
            <a href="https://accounts.zoho.in/home#security/app_password" {...ext}>
              Zoho’s security settings
            </a>
            , create an app password, add it in{" "}
            <a href={VERCEL_ENV} {...ext}>
              Vercel
            </a>{" "}
            as <code>MAIL_PASSWORD</code> (Production), and redeploy. IMAP also has to be on in Zoho Mail’s settings.
          </div>
        )}

        {enquiries.length > 0 && (
          <section className="card" style={{ borderColor: "#bfe5cc" }}>
            <div className="card-head">
              <h2>
                {enquiries.length} project {enquiries.length === 1 ? "enquiry" : "enquiries"} to answer
              </h2>
              <p>Sent from the form on your site.</p>
            </div>
            <ul className="fits">
              {enquiries.map((e) => (
                <li key={e.id}>
                  <div className="fit-top">
                    <strong>{e.name}</strong>
                    <span className="small muted">{[e.country, e.budget, ago(e.created_at)].filter(Boolean).join(" · ")}</span>
                  </div>
                  <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", margin: "6px 0" }}>{e.message}</p>
                  {e.page && <p className="small muted">Came from {e.page}</p>}
                  <div className="btn-row" style={{ marginTop: 8 }}>
                    <a className="btn btn-primary" href={`mailto:${encodeURIComponent(e.email)}?subject=${encodeURIComponent("Your project")}`}>
                      Reply to {e.email}
                    </a>
                    <form action={finishEnquiry}>
                      <input type="hidden" name="id" value={e.id} />
                      <Submit className="btn" busy="Saving…">
                        Answered
                      </Submit>
                    </form>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className={`switch ${settings.paused ? "off" : "on"}`}>
          <div className="switch-state">
            <span className="dot" />
            <div>
              <h2>{settings.paused ? "Sending is off" : "Sending is on"}</h2>
              {settings.paused ? (
                <p>Nothing gets emailed. It still finds companies and writes drafts, so you can read them before you switch it on.</p>
              ) : (
                <p>
                  Up to {limit} emails a day{limit < settings.dailyCap ? " for now (a new address starts slowly, 5 more each week)" : ""}{settings.weekdaysOnly ? ", Monday to Friday" : ""}, between {hours} India time, when the US and Europe
                  are at work. {open ? "The window is open now." : next ? `Next window opens ${when(next)}.` : ""} Sent in the last 24 hours: {sentToday}.
                </p>
              )}
            </div>
          </div>
          <form action={setPaused}>
            <input type="hidden" name="paused" value={settings.paused ? "0" : "1"} />
            {settings.paused ? (
              <>
                <Submit className="btn btn-go btn-big" busy="Turning on…" disabled={!gmail}>
                  Turn sending on
                </Submit>
                {!gmail && <p className="small muted" style={{ marginTop: 6, textAlign: "center" }}>Connect a mailbox first (step 2)</p>}
              </>
            ) : (
              <Submit className="btn btn-big" busy="Turning off…">
                Turn sending off
              </Submit>
            )}
          </form>
        </section>

        {setupLeft > 0 && (
          <section className="card">
            <div className="card-head">
              <h2>Get it running</h2>
              <p>
                {setup.length - setupLeft} of {setup.length} done
              </p>
            </div>
            <ol className="steps">
              {setup.map((s, i) => (
                <li key={s.title} className={s.done ? "done" : ""}>
                  <span className="tick">{s.done ? "✓" : i + 1}</span>
                  <div>
                    <h3>{s.title}</h3>
                    <p>{s.body}</p>
                  </div>
                  <div>{s.action}</div>
                </li>
              ))}
            </ol>
          </section>
        )}

        <section className="card">
          <div className="card-head">
            <h2>
              {rupees(income.month)} of {rupees(settings.monthlyGoal)} this month
            </h2>
            <Link href="/admin/settings" className="small">
              Change goal
            </Link>
          </div>
          <div className="goal" role="progressbar" aria-label="Income goal" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.round((income.month / settings.monthlyGoal) * 100))}>
            <i style={{ width: `${Math.min(100, (income.month / settings.monthlyGoal) * 100)}%` }} />
          </div>
          <p className="small" style={{ marginTop: 10, color: "var(--ink2)" }}>
            {remaining === 0
              ? "Goal reached."
              : income.clients
                ? `${rupees(remaining)} to go: about ${clientsNeeded} more client${clientsNeeded === 1 ? "" : "s"} at your average of ${rupees(perClient)} each. So far ${n.emailed} emailed, ${n.replied} replied, ${income.clients} paid.`
                : `${rupees(remaining)} to go. If a project pays ${rupees(perClient)}, that’s ${clientsNeeded} projects. When someone pays, add it on their company page and this uses your real numbers.`}
          </p>
          <p className="small muted" style={{ marginTop: 6 }}>
            {ranker}
          </p>
          <details style={{ marginTop: 12 }}>
            <summary className="small">Add or see payments</summary>
            <form action={addClientPayment} className="btn-row" style={{ marginTop: 10 }}>
              <input type="text" name="client" aria-label="Client" placeholder="Client" required maxLength={200} style={{ width: 200 }} />
              <input type="text" inputMode="numeric" name="amount" aria-label="Amount in rupees" placeholder="Amount in ₹" required style={{ width: 150 }} />
              <Submit className="btn" busy="Adding…">
                Add payment
              </Submit>
            </form>
            <ul className="rows small" style={{ marginTop: 8 }}>
              {payments.map((p) => (
                <li key={p.id}>
                  <span className="grow">
                    <strong>{rupees(p.amount)}</strong> from {p.who} <span className="muted">{when(p.paid_at)}</span>
                  </span>
                  <form action={removePayment}>
                    <input type="hidden" name="payment" value={p.id} />
                    <Submit className="btn btn-quiet btn-danger" busy="Removing…">
                      Remove
                    </Submit>
                  </form>
                </li>
              ))}
            </ul>
          </details>
        </section>

        <section className="card">
          <div className="card-head">
            <h2>Your pipeline</h2>
            <p>Click a step to see those companies.</p>
          </div>
          <div className="funnel">
            {funnel.map((f) => (
              <Link key={f.title} href={f.href} className={f.hot ? "hot" : ""}>
                <b>{f.n}</b>
                <strong>{f.title}</strong>
                <span>{f.text}</span>
              </Link>
            ))}
          </div>
          {n.unchecked > 0 && (
            <p className="muted small" style={{ marginTop: 12 }}>
              {n.unchecked} more {n.unchecked === 1 ? "post is" : "posts are"} waiting for the AI (it reads up to {settings.draftsPerDay} a day).
            </p>
          )}
        </section>

        <section className="card">
          <div className="card-head">
            <h2>Newest good fits</h2>
            <Link href="/admin/leads?group=good" className="small">
              All good fits
            </Link>
          </div>
          <ul className="fits">
            {fits.map((f) => (
              <li key={f.id}>
                <div className="fit-top">
                  <Link href={`/admin/leads/${f.id}`}>
                    <strong>{f.company}</strong>
                  </Link>
                  <span className="btn-row">
                    <FitPill score={f.score} />
                    <StatusPill status={f.status} />
                  </span>
                </div>
                <div className="fit-mail">
                  {f.subject && <>“{f.subject}” to </>}
                  {f.contact_email ? (
                    <>
                      {f.contact_email}
                      <MailCheck state={f.email_check} note={f.email_check_note} />
                    </>
                  ) : (
                    <span className="muted">no email address found</span>
                  )}
                </div>
                {f.reason && <div className="fit-why">{f.reason}</div>}
              </li>
            ))}
            {fits.length === 0 && <li className="empty">None yet. They show up here as the AI reads job posts.</li>}
          </ul>
        </section>

        <div className="grid2">
          <section className="card">
            <div className="card-head">
              <h2>Needs you</h2>
            </div>
            <ul className="rows">
              {replies.map((lead) => (
                <li key={lead.id}>
                  <div className="grow">
                    <Link href={`/admin/leads/${lead.id}`}>
                      <strong>{lead.company}</strong>
                    </Link>{" "}
                    replied <span className="muted small">{ago(lead.updated_at)}</span>
                  </div>
                  {lead.contact_email && (
                    <a
                      className="btn"
                      href={box?.id === "domain" ? "https://mail.zoho.in/" : `https://mail.google.com/mail/u/?authuser=${encodeURIComponent(sender)}#search/${encodeURIComponent(`from:${lead.contact_email}`)}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Open your inbox
                    </a>
                  )}
                </li>
              ))}
              {!settings.autoQueue && n.ready > 0 && (
                <li>
                  <div className="grow">
                    <strong>{n.ready}</strong> email{n.ready === 1 ? " is" : "s are"} waiting for your OK.
                  </div>
                  <Link className="btn" href="/admin/leads?group=good">
                    Review
                  </Link>
                </li>
              )}
              {n.no_email > 0 && (
                <li>
                  <div className="grow">
                    <strong>{n.no_email}</strong> good fit{n.no_email === 1 ? " has" : "s have"} no email address. If you find one, add it and press Send.
                  </div>
                  <Link className="btn" href="/admin/leads?group=good">
                    Look
                  </Link>
                </li>
              )}
              {replies.length === 0 && n.no_email === 0 && (settings.autoQueue || n.ready === 0) && (
                <li className="empty">Nothing right now. Replies will show up here.</li>
              )}
            </ul>
          </section>

          <section className="card">
            <div className="card-head">
              <h2>Going out next</h2>
              <Link href="/admin/outbox" className="small">
                All emails
              </Link>
            </div>
            {settings.paused && upcoming.length > 0 && <p className="muted small">Sending is off, so these are on hold.</p>}
            <ul className="rows">
              {upcoming.map((e) => (
                <li key={`${e.lead_id}-${e.step}`}>
                  <div className="grow">
                    <Link href={`/admin/leads/${e.lead_id}`}>{e.company}</Link> <span className="muted small">· {STEP[e.step]}</span>
                  </div>
                  <span className="small muted">{new Date(e.send_after).getTime() <= Date.now() ? "next window" : when(e.send_after)}</span>
                </li>
              ))}
              {upcoming.length === 0 && <li className="empty">Nothing lined up yet.</li>}
            </ul>
          </section>
        </div>

        <section className="card">
          <div className="card-head">
            <div>
              <h2>What it’s been doing</h2>
              <p className="muted small">It runs by itself every 15 minutes and looks for new job posts twice a day.</p>
            </div>
            <form action={runNow}>
              <Submit className="btn" busy="Checking… this can take a few minutes">
                Check for new companies now
              </Submit>
            </form>
          </div>
          <ul className="feed">
            {runs.map((run) => (
              <li key={run.id}>
                <time>{ago(run.started_at)}</time>
                <div>
                  {run.summary}
                  {run.error && <div style={{ color: "var(--bad)" }}>{run.error}</div>}
                </div>
              </li>
            ))}
            {runs.length === 0 && <li className="empty">Nothing yet.</li>}
          </ul>
        </section>

        {(!process.env.ENGINE_SECRET || !process.env.CRON_SECRET) && (
          <div className="notice notice-warn small">
            Server setup isn’t finished: {[!process.env.ENGINE_SECRET && "ENGINE_SECRET", !process.env.CRON_SECRET && "CRON_SECRET"].filter(Boolean).join(" and ")}{" "}
            missing in Vercel.
          </div>
        )}
      </div>
    </>
  );
}
