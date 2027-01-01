import Link from "next/link";
import { getPlan } from "@/lib/advisor";
import { ENOUGH, START, backtest, learnedSignals, verdict } from "@/lib/advisor/model";
import { rupees } from "../../ui";
import { num, rate } from "./parts";

const share = (n: number) => `${n > 0 && n < 0.1 ? (n * 100).toFixed(1) : Math.round(n * 100)}%`;
const BANDS = ["Lowest third", "Middle third", "Highest third"];

/**
 * Whether the ordering on Next has earned its keep: the reply model replayed against the companies
 * already emailed, what it has learned to look for, and how much of each number it prices with is
 * still a starting guess.
 */
export async function ModelView() {
  const { model, outcomes, evidence: e, book } = await getPlan();
  const test = backtest(outcomes);
  const state = verdict(test);
  const signals = learnedSignals(model);
  const odds = test && test.luck > 0 ? Math.round(1 / test.luck) : null;
  const tried = (wins: number, tries: number) => (tries ? `${num(wins)} of ${num(tries)} · ${rate(wins, tries)}` : "Nothing yet");
  const rows: { what: string; guess: string; yours: string; used: string }[] = [
    { what: "A cold email gets a reply", guess: share(START.reply.rate), yours: tried(e.reply.wins, e.reply.tries), used: share(e.reply.used) },
    { what: "A reply turns into a payment", guess: share(START.replyToPaid.rate), yours: tried(e.replyToPaid.wins, e.replyToPaid.tries), used: share(book.replyToPaid) },
    { what: "A site enquiry turns into a payment", guess: share(START.enquiryToPaid.rate), yours: tried(e.enquiryToPaid.wins, e.enquiryToPaid.tries), used: share(book.enquiryToPaid) },
    { what: "A paying client takes a retainer", guess: share(START.retainerTaken.rate), yours: tried(e.retainerTaken.wins, e.retainerTaken.tries), used: share(book.retainerTaken) },
    { what: "One project pays", guess: rupees(START.project.value), yours: e.project.mean == null ? "Nothing yet" : `${rupees(e.project.mean)} · ${num(e.project.n)} paid`, used: rupees(book.project) },
    { what: "One month of a retainer pays", guess: rupees(START.retainer.value), yours: e.retainer.mean == null ? "Nothing yet" : `${rupees(e.retainer.mean)} · ${num(e.retainer.n)} paid`, used: rupees(book.retainer) },
  ];
  return (
    <>
      <section className={`switch verdict ${state === "working" ? "on" : ""}`} id="verdict" data-state={state}>
        <span className="dot" aria-hidden="true" />
        <div>
          <h2>{state === "working" ? "It’s picking who replies" : state === "not-yet" ? "Not better than luck yet" : "Too early to tell"}</h2>
          <p className="small muted">
            {test ? (
              <>
                Replayed on your last {num(test.tested)} emailed companies a batch at a time, each batch rated only from the companies emailed before it: the third of each batch it rated highest sent{" "}
                {num(test.top.replies)} of the {num(test.replies)} replies.{" "}
                {state === "working"
                  ? odds && odds <= 1000
                    ? `Luck alone would do that about 1 time in ${num(odds)}.`
                    : "Luck alone would do that less than 1 time in 1,000."
                  : "Luck alone does that often enough that it proves nothing yet."}
              </>
            ) : (
              <>
                {e.reply.tries === 0
                  ? "No emailed company has had 14 days to answer yet."
                  : `${num(e.reply.tries)} emailed ${e.reply.tries === 1 ? "company has" : "companies have"} had 14 days to answer, and ${num(e.reply.wins)} of them did.`}{" "}
                A fair test needs {ENOUGH.companies} and {ENOUGH.replies}. Until then every company is rated close to the same, and Next is ordered by the starting guesses below.
              </>
            )}
          </p>
        </div>
        {state === "early" && (
          <Link className="btn" href="/admin/leads?group=good">
            Open companies
          </Link>
        )}
      </section>

      {test && (
        <section className="card" style={{ padding: 0 }} id="bands">
          <div className="card-head card-head-in">
            <h2>What it said against what happened</h2>
            <p>{num(test.tested)} companies, each batch cut into thirds by its rating</p>
          </div>
          <table className="rates">
            <thead>
              <tr>
                <th>It rated them</th>
                <th>Companies</th>
                <th>It said</th>
                <th>Replied</th>
              </tr>
            </thead>
            <tbody>
              {test.bands.map((band, i) => (
                <tr key={BANDS[i]}>
                  <td>{BANDS[i]}</td>
                  <td>{num(band.n)}</td>
                  <td>{share(band.said)}</td>
                  <td>
                    {rate(band.replies, band.n)} <span className="muted count">· {num(band.replies)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <section className="card" id="signals">
        <div className="card-head">
          <h2>{state === "working" ? "What it has learned to look for" : "What it leans towards so far"}</h2>
          <p>{state === "working" ? "Odds of a reply, against a company without it" : "Odds of a reply. Leanings this size also come from chance; unproven until the test above passes"}</p>
        </div>
        {signals.length ? (
          <ul className="ranks">
            {signals.map((signal) => (
              <li key={signal.name}>
                <span>{signal.name.replace(/^./, (c) => c.toUpperCase())}</span>
                <b className={signal.odds >= 1 ? "up" : "down"}>{signal.odds >= 1 ? `${signal.odds.toFixed(1)}× as likely` : `${(1 / signal.odds).toFixed(1)}× less likely`}</b>
                <i style={{ width: `${Math.min(100, (Math.abs(Math.log(signal.odds)) / Math.abs(Math.log(signals[0].odds))) * 100)}%` }} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="empty">Nothing yet. It needs replies to tell one kind of company from another.</p>
        )}
      </section>

      <section className="card" style={{ padding: 0 }} id="book">
        <div className="card-head card-head-in">
          <h2>The numbers it prices each step with</h2>
          <p>Each starts as a guess and moves to yours as outcomes are recorded</p>
        </div>
        <div className="table-wrap">
          <table className="tbl-stack">
            <thead>
              <tr>
                <th />
                <th>Starting guess</th>
                <th>Yours so far</th>
                <th>In use now</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.what}>
                  <td>
                    <strong>{row.what}</strong>
                  </td>
                  <td data-label="Starting guess" className="muted">
                    {row.guess}
                  </td>
                  <td data-label="Yours so far">{row.yours}</td>
                  <td data-label="In use now">
                    <b>{row.used}</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
