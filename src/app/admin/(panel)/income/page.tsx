import Link from "next/link";
import { getPlan } from "@/lib/advisor";
import { q } from "@/lib/engine/db";
import { addPayment, removePayment, repeatPayment } from "../../actions";
import { Submit } from "../../client";
import { Avatar, Flash, Goal, rupees, when } from "../../ui";

export const metadata = { title: "Income" };

type Row = { id: string; lead_id: string | null; who: string; amount: number; retainer: boolean; paid_at: string };

export default async function IncomePage({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const { ok, err } = await searchParams;
  const [rows, plan] = await Promise.all([
    q<Row>(
      `select p.id, p.lead_id, coalesce(l.company, e.name, nullif(p.client, ''), 'A client') as who, p.amount, p.retainer, p.paid_at
       from payments p left join leads l on l.id = p.lead_id left join enquiries e on e.id = p.enquiry_id
       order by p.paid_at desc, p.id desc
       limit 300`,
    ),
    getPlan(),
  ]);
  const names = [...new Set(rows.map((r) => r.who))];

  return (
    <>
      <header className="now-head">
        <div>
          <h1>Income</h1>
        </div>
        <Goal money={plan.money} />
      </header>
      <div className="stack">
        <Flash ok={ok} err={err} />

        <form action={addPayment} className="card pay-add">
          <input type="hidden" name="back" value="/admin/income" />
          <input type="text" name="client" list="clients" aria-label="Who paid" placeholder="Who paid" required maxLength={80} />
          <datalist id="clients">
            {names.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
          <input type="text" inputMode="numeric" name="amount" aria-label="Amount in rupees" placeholder="Amount in ₹" required />
          <label className="check">
            <input type="checkbox" name="retainer" />
            <span>Monthly retainer</span>
          </label>
          <Submit className="btn btn-go" busy="Adding…">
            Add payment
          </Submit>
        </form>

        <section className="card" style={{ padding: 0 }}>
          <div className="table-wrap">
            <table className="tbl-stack">
              <thead>
                <tr>
                  <th>From</th>
                  <th>Amount</th>
                  <th>When</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <div className="co">
                        <Avatar name={row.who} />
                        <div>
                          {row.lead_id ? (
                            <Link href={`/admin/leads/${row.lead_id}`}>
                              <strong>{row.who}</strong>
                            </Link>
                          ) : (
                            <strong>{row.who}</strong>
                          )}
                        </div>
                      </div>
                    </td>
                    <td data-label="Amount">
                      <span className="amount">{rupees(row.amount)}</span> {row.retainer && <span className="pill pill-good">Retainer</span>}
                    </td>
                    <td className="small" data-label="When">
                      {when(row.paid_at)}
                    </td>
                    <td>
                      <div className="btn-row row-end">
                        {row.retainer && (
                          <form action={repeatPayment}>
                            <input type="hidden" name="payment" value={row.id} />
                            <input type="hidden" name="back" value="/admin/income" />
                            <Submit className="btn" busy="Adding…">
                              Paid again
                            </Submit>
                          </form>
                        )}
                        <form action={removePayment}>
                          <input type="hidden" name="payment" value={row.id} />
                          <input type="hidden" name="back" value="/admin/income" />
                          <Submit className="btn btn-quiet btn-danger" busy="Removing…">
                            Remove
                          </Submit>
                        </form>
                      </div>
                    </td>
                  </tr>
                ))}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={4} className="empty">
                      No payments yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </>
  );
}
