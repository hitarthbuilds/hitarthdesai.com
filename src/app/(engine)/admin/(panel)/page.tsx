import Link from "next/link";
import { getPlan, type Advice, type Move, type Run } from "@/lib/advisor";
import { q } from "@/lib/engine/db";
import { inSendingWindow, sentInLastDay } from "@/lib/engine/engine";
import { getHealth } from "@/lib/engine/health";
import { gmailSetupProblem } from "@/lib/engine/mailer";
import { getSettings } from "@/lib/engine/settings";
import { addPayment, finishEnquiry, laterAdvice, loseEnquiry, repeatPayment, runNow, setPaused } from "../actions";
import { Submit } from "../client";
import { Flash, Goal, ago, rupees } from "../ui";

export const metadata = { title: "Next" };
/** "Look now" runs the whole engine inside this page's server action. */
export const maxDuration = 300;

/** What each suggested step's button runs. */
const RUN: Record<Run, (form: FormData) => Promise<void>> = {
  "sending-on": setPaused,
  "check-now": runNow,
  answered: finishEnquiry,
  "no-deal": loseEnquiry,
  "paid-again": repeatPayment,
};
/** Steps shown before the rest fold away. */
const SHOWN = 7;

/** Expected rupees, rounded so it reads as the estimate it is. */
function about(n: number) {
  const step = n >= 100_000 ? 10_000 : n >= 10_000 ? 1_000 : 100;
  return rupees(Math.round(n / step) * step);
}

function Button({ move, tone }: { move: Move; tone: string }) {
  if (move.type === "link") {
    return move.out ? (
      <a className={tone} href={move.href} target="_blank" rel="noreferrer">
        {move.label}
      </a>
    ) : (
      <Link className={tone} href={move.href}>
        {move.label}
      </Link>
    );
  }
  return (
    <form action={RUN[move.run]}>
      {Object.entries(move.fields ?? {}).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <input type="hidden" name="back" value="/admin" />
      <Submit className={tone} busy={move.busy}>
        {move.label}
      </Submit>
    </form>
  );
}

function Step({ advice, rank, first }: { advice: Advice; rank: number; first?: boolean }) {
  const worth = advice.expected != null && advice.expected >= 500 ? advice.expected : null;
  return (
    <li className={first ? "step step-first" : "step"}>
      <span className="step-n" aria-hidden="true">
        {String(rank).padStart(2, "0")}
      </span>
      <div className="step-what">
        <h2>{advice.title}</h2>
        <p>{advice.why}</p>
      </div>
      {worth != null && (
        <p className="step-worth" title={advice.chance == null ? "What it is expected to bring" : `${Math.round(advice.chance * 100)}% chance, priced over twelve months`}>
          <span>worth about</span>
          <b>{about(worth)}</b>
        </p>
      )}
      {advice.body &&
        (first ? (
          <blockquote className="step-body">{advice.body}</blockquote>
        ) : (
          <details className="step-read">
            <summary>Read it</summary>
            <blockquote className="step-body">{advice.body}</blockquote>
          </details>
        ))}
      <div className="step-moves">
        {advice.moves.map((move, i) => (
          <Button key={move.label} move={move} tone={i > 0 ? "btn" : first ? "btn btn-go btn-big" : "btn btn-primary"} />
        ))}
        {advice.paid && (
          <details className="step-paid">
            <summary className="btn">They paid</summary>
            <form action={addPayment}>
              {advice.paid.lead && <input type="hidden" name="lead" value={advice.paid.lead} />}
              {advice.paid.enquiry && <input type="hidden" name="enquiry" value={advice.paid.enquiry} />}
              <input type="hidden" name="back" value="/admin" />
              <input type="text" inputMode="numeric" name="amount" aria-label="Amount in rupees" placeholder="Amount in ₹" required />
              <label className="check">
                <input type="checkbox" name="retainer" />
                <span>Monthly retainer</span>
              </label>
              <Submit className="btn btn-primary" busy="Adding…">
                Add
              </Submit>
            </form>
          </details>
        )}
        <form action={laterAdvice} className="step-later">
          <input type="hidden" name="key" value={advice.key} />
          <input type="hidden" name="days" value={advice.later} />
          <Submit className="btn btn-quiet" busy="Hiding…" title={`Hide for ${advice.later} ${advice.later === 1 ? "day" : "days"}`}>
            Later
          </Submit>
        </form>
      </div>
    </li>
  );
}

export default async function Home({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const { ok, err } = await searchParams;
  const [plan, settings, sentToday, gmailHealth, [lastRun]] = await Promise.all([
    getPlan(),
    getSettings(),
    sentInLastDay(),
    getHealth("gmail"),
    q<{ started_at: string; summary: string | null; error: string | null }>(
      `select started_at, summary, error from runs where coalesce(summary, '') <> '' or error is not null order by started_at desc limit 1`,
    ),
  ]);
  const gmail = !gmailSetupProblem() && gmailHealth?.ok !== false;
  const { advice, money, learned } = plan;
  const today = new Date().toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "long" });

  return (
    <>
      <header className="now-head">
        <div>
          <p className="eyebrow">{today}</p>
          <h1>
            {advice.length ? (
              <>
                Do this next
              </>
            ) : (
              <>
                All clear
              </>
            )}
          </h1>
        </div>
        <Link href="/admin/income" className="goal-link" aria-label="Open income">
          <Goal money={money} />
        </Link>
      </header>

      <div className="stack">
        <Flash ok={ok} err={err} />

        {advice.length > 0 ? (
          <ol className="steps-next">
            {advice.slice(0, SHOWN).map((a, i) => (
              <Step key={a.key} advice={a} rank={i + 1} first={i === 0} />
            ))}
          </ol>
        ) : (
          <p className="card empty">Nothing needs you right now.</p>
        )}
        {advice.length > SHOWN && (
          <details className="steps-more">
            <summary>{advice.length - SHOWN} more</summary>
            <ol className="steps-next">
              {advice.slice(SHOWN).map((a, i) => (
                <Step key={a.key} advice={a} rank={SHOWN + i + 1} />
              ))}
            </ol>
          </details>
        )}

        <section className={`engine ${settings.paused ? "off" : "on"}`} aria-label="Sending">
          <span className="dot" aria-hidden="true" />
          <div className="engine-what">
            <h2>{settings.paused ? "Sending is off" : "Sending is on"}</h2>
            <p>
              {settings.paused ? "" : `${sentToday} of ${settings.dailyCap} sent today${inSendingWindow(settings) ? "" : " · outside sending hours"}`}
              {lastRun && (
                <>
                  {settings.paused ? "" : " · "}
                  {ago(lastRun.started_at)}: {lastRun.error ? <span className="bad-text">{lastRun.error}</span> : lastRun.summary}
                </>
              )}
            </p>
          </div>
          <form action={runNow}>
            <Submit className="btn" busy="Looking… this can take a few minutes">
              Look for companies now
            </Submit>
          </form>
          <form action={setPaused}>
            <input type="hidden" name="paused" value={settings.paused ? "0" : "1"} />
            {settings.paused ? (
              <Submit className="btn btn-primary" busy="Turning on…" disabled={!gmail} title={gmail ? undefined : "Connect Gmail first"}>
                Turn sending on
              </Submit>
            ) : (
              <Submit className="btn" busy="Turning off…">
                Turn sending off
              </Submit>
            )}
          </form>
        </section>

        <p className="model-note">
          Ordered by the money each step is expected to bring. Learned from {learned.emailed} {learned.emailed === 1 ? "company" : "companies"} emailed 14 or more days ago ({learned.replies}{" "}
          {learned.replies === 1 ? "reply" : "replies"}), {learned.enquiriesClosed} closed {learned.enquiriesClosed === 1 ? "enquiry" : "enquiries"} and {learned.clients} paying{" "}
          {learned.clients === 1 ? "client" : "clients"}. <Link href="/admin/analytics?view=model">Check it</Link>
        </p>
      </div>
    </>
  );
}
