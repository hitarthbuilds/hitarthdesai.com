/** Small pieces shared by the analytics views. */
export const num = (n: number) => Math.round(n).toLocaleString("en-IN");

export const ext = { target: "_blank", rel: "noreferrer" } as const;
export const VERCEL_ENV = "https://vercel.com/hitarthbuilds-projects/hitarthdesai-forged/settings/environment-variables";

/** Resolves to the data or the error, so a failed report shows a message instead of an error page. */
export const settle = <T,>(promise: Promise<T>) => promise.then((data) => ({ data, error: null }), (error: unknown) => ({ data: null, error }));

/** A share as a whole percentage; a dash when there is nothing to take a share of. */
export const pct = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : "–");

/** A reply rate, to one decimal while it is small enough for that to matter. */
export function rate(part: number, whole: number) {
  if (!(whole > 0)) return "–";
  const value = (part / whole) * 100;
  return `${value > 0 && value < 10 ? value.toFixed(1) : Math.round(value)}%`;
}

/** Rupees short enough for a tile: lakhs and crores above ₹1,00,000, the exact figure below. */
export function lakhs(n: number) {
  const short = (value: number) => String(Number(value.toFixed(2)));
  if (n >= 10_000_000) return `₹${short(n / 10_000_000)} Cr`;
  if (n >= 100_000) return `₹${short(n / 100_000)}L`;
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}

/** Steps that narrow, each with its count and its share of the step before (or of the first). */
export function Funnel({ steps, of = "previous" }: { steps: { label: string; n: number }[]; of?: "previous" | "first" }) {
  const max = Math.max(1, ...steps.map((step) => step.n));
  return (
    <ol className="funnel">
      {steps.map((step, i) => (
        <li key={step.label}>
          <span>{step.label}</span>
          <span className="funnel-bar">
            <i style={{ width: `${(step.n / max) * 100}%` }} />
          </span>
          <b>{num(step.n)}</b>
          <em>{i === 0 ? "" : pct(step.n, of === "first" ? steps[0].n : steps[i - 1].n)}</em>
        </li>
      ))}
    </ol>
  );
}

/** A split of the emailed companies: how many of each kind, and how many of those answered. Rates on fewer than ten are greyed. */
export function Rates({ title, rows }: { title: string; rows: { name: string; emailed: number; replied: number }[] }) {
  const top = Math.max(0.0001, ...rows.map((row) => (row.emailed ? row.replied / row.emailed : 0)));
  return (
    <section className="card" style={{ padding: 0 }}>
      <div className="card-head card-head-in">
        <h2>{title}</h2>
      </div>
      <table className="rates">
        <thead>
          <tr>
            <th />
            <th>Emailed</th>
            <th>Replied</th>
            <th>Rate</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.name}>
              <td>{row.name}</td>
              <td>{num(row.emailed)}</td>
              <td>{num(row.replied)}</td>
              <td className={row.emailed < 10 ? "muted" : undefined} title={row.emailed < 10 ? "Too few to read much into" : undefined}>
                <span className="meter" aria-hidden="true">
                  <i style={{ width: `${row.emailed ? (row.replied / row.emailed / top) * 100 : 0}%` }} />
                </span>
                {rate(row.replied, row.emailed)}
              </td>
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={4} className="empty">
                Nobody emailed in this period has had time to answer.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </section>
  );
}
