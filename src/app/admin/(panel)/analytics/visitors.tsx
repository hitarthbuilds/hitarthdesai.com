import Link from "next/link";
import { Suspense } from "react";
import { Ga4Error, RANGES, ga4Configured, getDeeper, getLive, getOverview, type Days, type Ranked, type Totals } from "@/lib/ga4";
import { Funnel, pct } from "./parts";

const ext = { target: "_blank", rel: "noreferrer" } as const;
const VERCEL_ENV = "https://vercel.com/hitarthbuilds-projects/hitarthdesai-forged/settings/environment-variables";
const num = (n: number) => Math.round(n).toLocaleString("en-IN");
const time = (s: number) => (s < 60 ? `${Math.round(s)}s` : `${Math.floor(s / 60)}m ${Math.round(s % 60)}s`);
const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" });
/** GA4's "202612251405", already in the property's time zone. */
const minute = (at: string) => {
  const date = new Date(`${at.slice(0, 4)}-${at.slice(4, 6)}-${at.slice(6, 8)}T${at.slice(8, 10)}:${at.slice(10, 12)}:00Z`);
  if (Number.isNaN(date.getTime())) return "Unknown";
  return date.toLocaleString("en-IN", { timeZone: "UTC", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });
};

/** Who came, from Google Analytics; and under it, which of them stayed and wrote in. */
export function Visitors({ days, abroad }: { days: Days; abroad: boolean }) {
  if (!ga4Configured()) return <Setup />;
  const href = (d: Days, outside: boolean) => `/admin/analytics?view=visitors&days=${d}${outside ? "&where=abroad" : ""}`;
  return (
    <>
      <Suspense fallback={<section className="card empty">Checking who’s on the site…</section>}>
        <LiveNow />
      </Suspense>
      <nav className="chips" aria-label="Period" style={{ margin: 0 }}>
        {RANGES.map((d) => (
          <Link key={d} href={href(d, abroad)} aria-current={d === days ? "page" : undefined}>
            Last {d} days
          </Link>
        ))}
        <span style={{ width: 10 }} />
        <Link href={href(days, false)} aria-current={abroad ? undefined : "page"}>
          Everywhere
        </Link>
        <Link href={href(days, true)} aria-current={abroad ? "page" : undefined}>
          Outside India
        </Link>
      </nav>
      <Suspense key={`${days}${abroad}`} fallback={<section className="card empty">Loading from Google Analytics…</section>}>
        <Report days={days} abroad={abroad} />
      </Suspense>
      <Suspense key={`deeper${days}${abroad}`} fallback={<section className="card empty">Working out who stayed and who wrote in…</section>}>
        <DeeperReport days={days} abroad={abroad} />
      </Suspense>
    </>
  );
}

function Problem({ error }: { error: unknown }) {
  if (!(error instanceof Ga4Error)) console.error("[ga4]", error);
  return <div className="notice notice-bad">{error instanceof Ga4Error ? error.message : "Couldn’t reach Google Analytics. Reload in a minute."}</div>;
}

/** Resolves to the data or the error, so a failed report shows a message instead of an error page. */
const settle = <T,>(promise: Promise<T>) => promise.then((data) => ({ data, error: null }), (error: unknown) => ({ data: null, error }));

async function LiveNow() {
  const { data: live, error } = await settle(getLive());
  if (!live) return <Problem error={error} />;
  return (
    <section className={`switch ${live.visitors ? "on" : ""}`}>
      <div style={{ width: "100%" }}>
        <h2>{live.visitors ? `${num(live.visitors)} ${live.visitors === 1 ? "person" : "people"} on the site in the last 30 minutes` : "Nobody on the site in the last 30 minutes"}</h2>
        {live.rows.length > 0 && (
          <ul className="rows small" style={{ marginTop: 6 }}>
            {live.rows.map((row, i) => (
              <li key={i}>
                <span className="grow">
                  <strong>{row.place}</strong> · {row.page}
                </span>
                <span className="muted">
                  {row.device}
                  {row.n > 1 ? ` · ${row.n} people` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

async function Report({ days, abroad }: { days: Days; abroad: boolean }) {
  const { data, error } = await settle(getOverview(days, abroad));
  if (!data) return <Problem error={error} />;
  const { now, before } = data;
  const tiles: { label: string; key: keyof Totals; show: (n: number) => string }[] = [
    { label: "Visitors", key: "visitors", show: num },
    { label: "Visits", key: "visits", show: num },
    { label: "Stayed", key: "stayed", show: num },
    { label: "Pages viewed", key: "views", show: num },
    { label: "Average visit", key: "seconds", show: time },
  ];
  return (
    <>
      <section className="stats">
        {tiles.map(({ label, key, show }) => (
          <div key={key}>
            <span>{label}</span>
            <b>{show(now[key])}</b>
            <span>
              <Change now={now[key]} before={before[key]} />
              was {show(before[key])}
            </span>
          </div>
        ))}
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Visitors a day</h2>
          <p>Today so far: {num(data.today)}</p>
        </div>
        <DayChart days={data.days} />
      </section>

      <div className="grid2">
        <List title="How they found you" unit="Visits" rows={data.sources} />
        <List title="Where they are" unit="Visitors" rows={data.places} />
        <List title="What they read" unit="Minutes" rows={data.pages} />
        <div className="stack" style={{ alignContent: "start" }}>
          <List title="What they did" unit="Times" rows={data.actions} empty="No clicks on contact links, your résumé or projects in this period." />
          <List title="What they used" unit="Visitors" rows={data.devices} />
        </div>
      </div>

      <section className="card" style={{ padding: 0 }}>
        <div className="card-head card-head-in">
          <h2>Latest visits</h2>
          <p>{data.timeZone.replaceAll("_", " ")} time</p>
        </div>
        <div className="table-wrap">
          <table className="tbl-stack">
            <thead>
              <tr>
                <th>When</th>
                <th>From</th>
                <th>Found you through</th>
                <th>First page</th>
                <th>Device</th>
              </tr>
            </thead>
            <tbody className="small">
              {data.visits.map((visit, i) => (
                <tr key={i}>
                  <td style={{ whiteSpace: "nowrap" }} data-label="When">
                    {minute(visit.at)}
                  </td>
                  <td data-label="From">
                    {visit.place}
                    {visit.n > 1 && <span className="muted"> · {visit.n} visits</span>}
                  </td>
                  <td data-label="Found through">{visit.source}</td>
                  <td className="clip" title={visit.landing} data-label="First page">
                    {visit.landing}
                  </td>
                  <td data-label="Device">{visit.device}</td>
                </tr>
              ))}
              {data.visits.length === 0 && (
                <tr>
                  <td colSpan={5} className="empty">
                    No visits in this period.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

/** Which visits were worth having: how far people got, and which sources and first pages led to an enquiry. */
async function DeeperReport({ days, abroad }: { days: Days; abroad: boolean }) {
  const { data, error } = await settle(getDeeper(days, abroad));
  if (!data) return <Problem error={error} />;
  const people = data.fresh + data.returning;
  return (
    <>
      <section className="card">
        <div className="card-head">
          <h2>How far they get</h2>
          <p>Share of visitors</p>
        </div>
        <Funnel steps={data.reach} of="first" />
      </section>

      <section className="card" style={{ padding: 0 }}>
        <div className="card-head card-head-in">
          <h2>Which sources stay and write in</h2>
          <p>Last {days} days</p>
        </div>
        <div className="table-wrap">
          <table className="tbl-stack">
            <thead>
              <tr>
                <th>Found you through</th>
                <th>Visits</th>
                <th>Stayed</th>
                <th>Average visit</th>
                <th>Enquiries</th>
              </tr>
            </thead>
            <tbody>
              {data.sources.map((row) => (
                <tr key={row.name}>
                  <td className="clip" title={row.name}>
                    <strong>{row.name}</strong>
                  </td>
                  <td data-label="Visits">{num(row.visits)}</td>
                  <td data-label="Stayed">
                    <span>
                      {num(row.stayed)} <span className="muted">· {pct(row.stayed, row.visits)}</span>
                    </span>
                  </td>
                  <td data-label="Average visit">{time(row.seconds)}</td>
                  <td data-label="Enquiries">{row.enquiries ? <b className="hit">{num(row.enquiries)}</b> : <span className="muted">0</span>}</td>
                </tr>
              ))}
              {data.sources.length === 0 && (
                <tr>
                  <td colSpan={5} className="empty">
                    No visits in this period.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card" style={{ padding: 0 }}>
        <div className="card-head card-head-in">
          <h2>Which first pages hold them</h2>
          <p>The page a visit began on</p>
        </div>
        <div className="table-wrap">
          <table className="tbl-stack">
            <thead>
              <tr>
                <th>First page</th>
                <th>Visits</th>
                <th>Stayed</th>
                <th>Enquiries</th>
              </tr>
            </thead>
            <tbody>
              {data.landings.map((row) => (
                <tr key={row.name}>
                  <td className="clip" title={row.name}>
                    <strong>{row.name}</strong>
                  </td>
                  <td data-label="Visits">{num(row.visits)}</td>
                  <td data-label="Stayed">
                    <span>
                      {num(row.stayed)} <span className="muted">· {pct(row.stayed, row.visits)}</span>
                    </span>
                  </td>
                  <td data-label="Enquiries">{row.enquiries ? <b className="hit">{num(row.enquiries)}</b> : <span className="muted">0</span>}</td>
                </tr>
              ))}
              {data.landings.length === 0 && (
                <tr>
                  <td colSpan={4} className="empty">
                    No visits in this period.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid2">
        <section className="card">
          <div className="card-head">
            <h2>Countries that stay</h2>
            <p>Visitors · stayed</p>
          </div>
          <ul className="ranks">
            {data.countries.map((row) => (
              <li key={row.name}>
                <span title={row.name}>{row.name}</span>
                <b>
                  {num(row.visitors)} · {pct(row.stayed, row.visitors)}
                </b>
                <i style={{ width: `${(row.visitors / Math.max(1, ...data.countries.map((c) => c.visitors))) * 100}%` }} />
              </li>
            ))}
            {data.countries.length === 0 && <li className="empty">Nothing in this period.</li>}
          </ul>
        </section>
        <List
          title="First visit or back again"
          unit="Visitors"
          rows={people ? [{ name: `First visit · ${pct(data.fresh, people)}`, n: data.fresh }, { name: `Came back · ${pct(data.returning, people)}`, n: data.returning }] : []}
        />
      </div>
    </>
  );
}

/** How a number moved against the period before, as a percentage; nothing when there is no earlier figure. */
function Change({ now, before }: { now: number; before: number }) {
  if (!before || now === before) return null;
  const pct = Math.round(((now - before) / before) * 100);
  if (!pct) return null;
  return <em className={pct > 0 ? "up" : "down"}>{pct > 0 ? `↑ ${pct}%` : `↓ ${-pct}%`}</em>;
}

function DayChart({ days }: { days: { date: string; visitors: number }[] }) {
  const max = Math.max(...days.map((d) => d.visitors));
  if (!max) return <p className="empty">No visitors in this period.</p>;
  return (
    <>
      <div className="daychart">
        <span className="daychart-max">{num(max)}</span>
        {days.map((d) => (
          <div key={d.date} className="daychart-day" tabIndex={0} aria-label={`${day(d.date)}: ${d.visitors} visitors`}>
            <i style={{ height: `${(d.visitors / max) * 100}%` }} />
            <span className="daychart-tip">
              <b>{num(d.visitors)}</b> {day(d.date)}
            </span>
          </div>
        ))}
      </div>
      <div className="daychart-axis">
        <span>{day(days[0].date)}</span>
        <span>{day(days[days.length - 1].date)}</span>
      </div>
      <details className="small" style={{ marginTop: 10 }}>
        <summary>Show as a table</summary>
        <table>
          <thead>
            <tr>
              <th>Day</th>
              <th>Visitors</th>
            </tr>
          </thead>
          <tbody>
            {days.toReversed().map((d) => (
              <tr key={d.date}>
                <td>{day(d.date)}</td>
                <td>{num(d.visitors)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  );
}

function List({ title, unit, rows, empty = "Nothing in this period." }: { title: string; unit: string; rows: Ranked[]; empty?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <section className="card">
      <div className="card-head">
        <h2>{title}</h2>
        <p>{unit}</p>
      </div>
      <ul className="ranks">
        {rows.map((row, i) => (
          <li key={i}>
            <span title={row.name}>{row.name}</span>
            <b>{num(row.n)}</b>
            <i style={{ width: `${(row.n / max) * 100}%` }} />
          </li>
        ))}
        {rows.length === 0 && <li className="empty">{empty}</li>}
      </ul>
    </section>
  );
}

function Setup() {
  const steps = [
    {
      title: "Turn on the Analytics API.",
      body: (
        <>
          Open the{" "}
          <a href="https://console.cloud.google.com/apis/library/analyticsdata.googleapis.com" {...ext}>
            Google Analytics Data API
          </a>{" "}
          in Google Cloud, pick or create a project, and press Enable.
        </>
      ),
    },
    {
      title: "Create a service account and its key.",
      body: (
        <>
          In the same project, open{" "}
          <a href="https://console.cloud.google.com/iam-admin/serviceaccounts" {...ext}>
            Service accounts
          </a>
          , create one (any name, no roles), then open it → Keys → Add key → JSON. A file downloads. Treat it like a password.
        </>
      ),
    },
    {
      title: "Let it read your Analytics.",
      body: (
        <>
          In{" "}
          <a href="https://analytics.google.com/" {...ext}>
            Google Analytics
          </a>{" "}
          → Admin → Property access management, add the service account’s email address as a Viewer. Then open Property details and copy the property ID (only digits).
        </>
      ),
    },
    {
      title: "Add both to Vercel and redeploy.",
      body: (
        <>
          In{" "}
          <a href={VERCEL_ENV} {...ext}>
            Vercel’s environment variables
          </a>{" "}
          (Production), set <code>GA4_PROPERTY_ID</code> to the digits and <code>GA4_SERVICE_ACCOUNT</code> to everything inside the JSON file.
        </>
      ),
    },
  ];
  return (
    <section className="card">
      <div className="card-head">
        <h2>Connect Google Analytics</h2>
        <p>The site already sends its visits there. This lets the panel read them.</p>
      </div>
      <ol className="steps">
        {steps.map((step, i) => (
          <li key={step.title}>
            <span className="tick">{i + 1}</span>
            <div>
              <h3>{step.title}</h3>
              <p>{step.body}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
