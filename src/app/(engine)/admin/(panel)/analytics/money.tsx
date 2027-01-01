import Link from "next/link";
import { getIncome } from "@/lib/insights";
import { rupees } from "../../ui";
import { lakhs, num, pct } from "./parts";

/** Income over the year: what came in each month and how much of it repeats, where clients came from, and how far retainers are from the goal. */
export async function MoneyView() {
  const income = await getIncome();
  const { monthly, months } = income;
  const max = Math.max(...months.map((m) => m.projects + m.retainers));
  const usual = monthly.clients ? monthly.now / monthly.clients : null;
  const gap = Math.max(0, income.goal - monthly.now);
  const today = new Date();
  const reached = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + (income.monthsToGoal ?? 0), 1));
  const moved = monthly.before ? Math.round(((monthly.now - monthly.before) / monthly.before) * 100) : 0;
  return (
    <>
      <section className={`switch ${income.monthsToGoal != null ? "on" : ""}`} id="pace">
        <div>
          <h2>
            {income.monthsToGoal === 0
              ? "Retainers have reached the goal"
              : income.monthsToGoal != null
                ? `At this pace, ${income.monthsToGoal} ${income.monthsToGoal === 1 ? "month" : "months"} to the goal`
                : monthly.now
                  ? "Retainers haven’t grown in 90 days"
                  : "No retainer yet"}
          </h2>
          <p className="small muted">
            {income.monthsToGoal != null && income.monthsToGoal > 0 && `${reached.toLocaleDateString("en-IN", { timeZone: "UTC", month: "long", year: "numeric" })}, if retainers keep growing as in the last 90 days. `}
            {gap > 0 && `${rupees(gap)} a month still to add${usual ? `: ${Math.ceil(gap / usual)} more at the usual ${rupees(usual)}` : ""}.`}
          </p>
        </div>
        {gap > 0 && (
          <Link className="btn btn-primary" href="/admin">
            Open Next
          </Link>
        )}
      </section>

      {income.total > 0 && (
        <>
          <section className="stats" id="money-tiles">
            <div>
              <span>Retainers a month</span>
              <b title={rupees(monthly.now)}>{lakhs(monthly.now)}</b>
              <span>
                {moved !== 0 && <em className={moved > 0 ? "up" : "down"}>{moved > 0 ? `↑ ${moved}%` : `↓ ${-moved}%`}</em>}
                was {rupees(monthly.before)} 90 days ago
              </span>
            </div>
            <div>
              <span>Of the goal</span>
              <b>{pct(monthly.now, income.goal)}</b>
              <span>{lakhs(income.goal)} a month</span>
            </div>
            <div>
              <span>On retainer</span>
              <b>{num(monthly.clients)}</b>
              <span>{monthly.lapsed ? `${num(monthly.lapsed)} stopped paying` : `of ${num(income.clients)} ${income.clients === 1 ? "client" : "clients"}`}</span>
            </div>
            <div>
              <span>Usual project</span>
              <b title={income.project.mean == null ? undefined : rupees(income.project.mean)}>{income.project.mean == null ? "–" : lakhs(income.project.mean)}</b>
              <span>
                from {num(income.project.n)} {income.project.n === 1 ? "payment" : "payments"}
              </span>
            </div>
            <div>
              <span>All income</span>
              <b title={rupees(income.total)}>{lakhs(income.total)}</b>
              <span>since the first payment</span>
            </div>
          </section>

          <section className="card" id="months">
            <div className="card-head">
              <h2>Income a month</h2>
              <p className="key">
                <i /> Projects <i className="ret" /> Retainers
              </p>
            </div>
            {max > 0 ? (
              <>
                <div className="daychart months">
                  <span className="daychart-max">{lakhs(max)}</span>
                  {months.map((m) => (
                    <div key={m.key} className="daychart-day" tabIndex={0} aria-label={`${m.label}: ${rupees(m.projects)} from projects, ${rupees(m.retainers)} from retainers`}>
                      <i className="ret" style={{ height: `${(m.retainers / max) * 100}%` }} />
                      <i style={{ height: `${(m.projects / max) * 100}%` }} />
                      <span className="daychart-tip">
                        <b>{rupees(m.projects + m.retainers)}</b> {m.label} · {rupees(m.retainers)} on retainer
                      </span>
                    </div>
                  ))}
                </div>
                <div className="daychart-axis">
                  <span>{months[0].label}</span>
                  <span>{months[months.length - 1].label}</span>
                </div>
                <details className="small" style={{ marginTop: 10 }}>
                  <summary>Show as a table</summary>
                  <table>
                    <thead>
                      <tr>
                        <th>Month</th>
                        <th>Projects</th>
                        <th>Retainers</th>
                      </tr>
                    </thead>
                    <tbody>
                      {months.toReversed().map((m) => (
                        <tr key={m.key}>
                          <td>{m.label}</td>
                          <td>{rupees(m.projects)}</td>
                          <td>{rupees(m.retainers)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </details>
              </>
            ) : (
              <p className="empty">No payments in the last twelve months.</p>
            )}
          </section>

          <div className="grid2">
            <section className="card" id="origins">
              <div className="card-head">
                <h2>Where paying clients came from</h2>
                <p>Clients · income</p>
              </div>
              <ul className="ranks">
                {income.origins.map((row) => (
                  <li key={row.name}>
                    <span>{row.name}</span>
                    <b>
                      {num(row.clients)} · {rupees(row.revenue)}
                    </b>
                    <i style={{ width: `${(row.revenue / Math.max(1, ...income.origins.map((o) => o.revenue))) * 100}%` }} />
                  </li>
                ))}
                {income.origins.length === 0 && <li className="empty">No payments yet.</li>}
              </ul>
            </section>
            <section className="card" id="clients">
              <div className="card-head">
                <h2>Clients by what they’ve paid</h2>
                <Link href="/admin/income" className="small">
                  Open income
                </Link>
              </div>
              <ul className="rows">
                {income.top.map((client) => (
                  <li key={`${client.name}${client.since}`}>
                    <span className="grow">
                      <strong>{client.name}</strong>
                      {client.retainer != null && <span className="muted small"> · {rupees(client.retainer)} a month</span>}
                    </span>
                    <b>{rupees(client.total)}</b>
                  </li>
                ))}
                {income.top.length === 0 && <li className="empty">No payments yet.</li>}
              </ul>
            </section>
          </div>
        </>
      )}
      {income.total === 0 && (
        <section className="card empty">
          <p>No payment recorded yet.</p>
          <div className="btn-row" style={{ justifyContent: "center", marginTop: 14 }}>
            <Link className="btn" href="/admin/income">
              Open income
            </Link>
          </div>
        </section>
      )}
    </>
  );
}
