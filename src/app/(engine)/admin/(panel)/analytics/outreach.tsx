import Link from "next/link";
import { PERIODS, getOutreach, type Period } from "@/lib/insights";
import { rupees } from "../../ui";
import { Funnel, Rates, lakhs, num, rate } from "./parts";

const span = (days: Period) => (days === 365 ? "Last year" : `Last ${days} days`);
const AFTER = ["After the first email", "After one follow-up", "After two or more"];

/** Outreach, counted from the panel's own records: where job posts drop out on the way to a payment, and which kinds of company answer. */
export async function OutreachView({ days }: { days: Period }) {
  const data = await getOutreach(days);
  const { enquiries: e, mail } = data;
  const replies = data.after.reduce((sum, row) => sum + row.replied, 0);
  const quiet = data.funnel[0].n === 0 && e.total === 0 && mail.sent === 0;
  const wait = e.hoursToAnswer == null ? "–" : e.hoursToAnswer < 1 ? "Under an hour" : e.hoursToAnswer < 48 ? `${Math.round(e.hoursToAnswer)} hrs` : `${Math.round(e.hoursToAnswer / 24)} days`;
  return (
    <>
      <nav className="chips" aria-label="Period">
        {PERIODS.map((d) => (
          <Link key={d} href={`/admin/analytics?view=outreach&days=${d}`} aria-current={d === days ? "page" : undefined}>
            {span(d)}
          </Link>
        ))}
      </nav>

      {quiet && (
        <section className="card empty">
          <p>Nothing found, sent or received in the {span(days).toLowerCase()}.</p>
          <div className="btn-row" style={{ justifyContent: "center", marginTop: 14 }}>
            <Link className="btn" href="/admin">
              Open Next
            </Link>
          </div>
        </section>
      )}

      {data.findings.length > 0 && (
        <section className="card" id="findings">
          <div className="card-head">
            <h2>Worth acting on</h2>
          </div>
          <ul className="rows">
            {data.findings.map((finding) => (
              <li key={finding.text}>
                <span className="grow">{finding.text}</span>
                <Link className="btn" href={finding.href}>
                  {finding.label}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {data.funnel[0].n > 0 && (
        <>
          <section className="card" id="funnel">
            <div className="card-head">
              <h2>From job post to payment</h2>
              <p>Posts found in the {span(days).toLowerCase()} · share of the step before</p>
            </div>
            <Funnel steps={data.funnel} />
          </section>

          <section className="card" style={{ padding: 0 }} id="boards">
            <div className="card-head card-head-in">
              <h2>By job board</h2>
            </div>
            <div className="table-wrap">
              <table className="tbl-stack">
                <thead>
                  <tr>
                    <th>Board</th>
                    <th>Found</th>
                    <th>Good fits</th>
                    <th>Emailed</th>
                    <th>Replied</th>
                    <th>Paid</th>
                    <th>Income</th>
                  </tr>
                </thead>
                <tbody>
                  {data.sources.map((row) => (
                    <tr key={row.source}>
                      <td>
                        <strong>{row.source}</strong>
                      </td>
                      <td data-label="Found">{num(row.found)}</td>
                      <td data-label="Good fits">{num(row.fit)}</td>
                      <td data-label="Emailed">{num(row.emailed)}</td>
                      <td data-label="Replied">
                        <span>
                          {num(row.replied)} <span className="muted">· {rate(row.replied, row.emailed)}</span>
                        </span>
                      </td>
                      <td data-label="Paid">{num(row.paid)}</td>
                      <td data-label="Income">{row.revenue ? <b className="hit">{rupees(row.revenue)}</b> : <span className="muted">–</span>}</td>
                    </tr>
                  ))}
                  {data.sources.length === 0 && (
                    <tr>
                      <td colSpan={7} className="empty">
                        No job posts found in this period.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {data.settled.emailed > 0 && (
        <>
          <p className="model-note">
            Who answers, among the {num(data.settled.emailed)} {data.settled.emailed === 1 ? "company" : "companies"} that have had 14 days to reply (an email that bounced is left out): {num(data.settled.replied)} answered (
            {rate(data.settled.replied, data.settled.emailed)}).
          </p>
          <div className="grid2" id="cuts">
            {data.cuts.map((cut) => (
              <Rates key={cut.title} title={cut.title} rows={cut.rows} />
            ))}
          </div>
        </>
      )}

      {mail.sent + mail.failed > 0 && (
        <div className="grid2">
          <section className="card" id="after">
            <div className="card-head">
              <h2>Which email got the reply</h2>
              <p>Replies</p>
            </div>
            <ul className="ranks">
              {data.after.map((row, i) => (
                <li key={row.emails}>
                  <span>{AFTER[i]}</span>
                  <b>{num(row.replied)}</b>
                  <i style={{ width: `${replies ? (row.replied / replies) * 100 : 0}%` }} />
                </li>
              ))}
            </ul>
          </section>
          <section className="card" id="mail">
            <div className="card-head">
              <h2>Email health</h2>
              <p>{span(days)}</p>
            </div>
            <ul className="rows">
              <li>
                <span className="grow">Sent</span>
                <b>{num(mail.sent)}</b>
              </li>
              <li>
                <span className="grow">Failed to send</span>
                {mail.failed ? (
                  <Link href="/admin/outbox?tab=failed" className="bad-text">
                    {num(mail.failed)}
                  </Link>
                ) : (
                  <b>0</b>
                )}
              </li>
              <li>
                <span className="grow">Bounced or dead address</span>
                <b>{num(mail.bounced)}</b>
              </li>
              <li>
                <span className="grow">Unsubscribed</span>
                <b>{num(mail.unsubscribed)}</b>
              </li>
            </ul>
          </section>
        </div>
      )}

      {e.total > 0 && (
        <>
          <section className="stats" id="enquiries" aria-label="Enquiries from the site">
            <div>
              <span>Site enquiries</span>
              <b>{num(e.total)}</b>
              <span>{e.open ? `${num(e.open)} waiting` : "None waiting"}</span>
            </div>
            <div>
              <span>Answered</span>
              <b>{num(e.answered)}</b>
              <span>{rate(e.answered, e.total)} of them</span>
            </div>
            <div>
              <span>Time to answer</span>
              <b>{wait}</b>
              <span>The middle one</span>
            </div>
            <div>
              <span>Won</span>
              <b>{num(e.won)}</b>
              <span>
                {rate(e.won, e.won + e.lost)} of those decided · {num(e.lost)} lost
              </span>
            </div>
            <div>
              <span>Income from them</span>
              <b title={rupees(e.revenue)}>{lakhs(e.revenue)}</b>
              <span>{span(days)}</span>
            </div>
          </section>
          <div className="grid2">
            <Tally title="Where enquiries began" rows={e.pages} />
            <Tally title="Enquiries by country" rows={e.countries} />
          </div>
        </>
      )}
    </>
  );
}

function Tally({ title, rows }: { title: string; rows: { name: string; n: number; won: number }[] }) {
  const max = Math.max(1, ...rows.map((row) => row.n));
  return (
    <section className="card">
      <div className="card-head">
        <h2>{title}</h2>
        <p>Enquiries · won</p>
      </div>
      <ul className="ranks">
        {rows.map((row) => (
          <li key={row.name}>
            <span title={row.name}>{row.name}</span>
            <b>
              {num(row.n)} · {num(row.won)}
            </b>
            <i style={{ width: `${(row.n / max) * 100}%` }} />
          </li>
        ))}
        {rows.length === 0 && <li className="empty">No enquiries in this period.</li>}
      </ul>
    </section>
  );
}
