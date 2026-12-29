import Link from "next/link";
import { Suspense } from "react";
import { Ga4Error, RANGES, ga4Configured, getBehaviour, getLinkStats, getLive, getOverview, type Behaviour as BehaviourData, type Days, type Ranked, type Totals } from "@/lib/ga4";
import { PLACES, listLinks, sharePages } from "@/lib/links";
import { addLink } from "../../actions";
import { CopyButton, Submit } from "../../client";
import { Flash, ago } from "../../ui";

export const metadata = { title: "Visitors" };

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

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<{ days?: string; where?: string; ok?: string; err?: string }> }) {
  const params = await searchParams;
  const requested = Number(params.days);
  const abroad = params.where === "abroad";
  const href = (d: Days, outside: boolean) => `/admin/analytics?days=${d}${outside ? "&where=abroad" : ""}`;
  const days: Days = RANGES.find((d) => d === requested) ?? 28;
  return (
    <>
      <div className="adm-intro">
        <h1>Visitors</h1>
        <p>Who’s coming to hitarthdesai.com, how they found it and what they did. Google Analytics shows places and sources, never names.</p>
      </div>
      {ga4Configured() ? (
        <div className="stack">
          <Flash ok={params.ok} err={params.err} />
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
          <Links />
        </div>
      ) : (
        <Setup />
      )}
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
  const [{ data, error }, behaviour] = await Promise.all([settle(getOverview(days, abroad)), settle(getBehaviour(days, abroad))]);
  if (!data) return <Problem error={error} />;
  const { now, before } = data;
  const tiles: { label: string; key: keyof Totals; show: (n: number) => string }[] = [
    { label: "Visitors", key: "visitors", show: num },
    { label: "Visits", key: "visits", show: num },
    { label: "Visits that stayed", key: "stayed", show: num },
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
              {show(before[key])} in the {days} days before
            </span>
          </div>
        ))}
      </section>

      <p className="chip-note" style={{ margin: 0 }}>
        Visits that stayed lasted over 10 seconds or opened a second page. The rest are often bots.
      </p>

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

      {behaviour.data ? <Behaviour data={behaviour.data} /> : <Problem error={behaviour.error} />}

      <section className="card" style={{ padding: 0 }}>
        <div className="card-head" style={{ padding: "20px 22px 0" }}>
          <h2>Latest visits</h2>
          <p>Google can take a day to list a visit. Times are {data.timeZone.replaceAll("_", " ")}.</p>
        </div>
        <div className="table-wrap">
          <table>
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
                  <td style={{ whiteSpace: "nowrap" }}>{minute(visit.at)}</td>
                  <td>
                    {visit.place}
                    {visit.n > 1 && <span className="muted"> · {visit.n} visits</span>}
                  </td>
                  <td>{visit.source}</td>
                  <td className="clip" title={visit.landing}>
                    {visit.landing}
                  </td>
                  <td>{visit.device}</td>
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

function Behaviour({ data }: { data: BehaviourData }) {
  return (
    <>
      <div className="grid2">
        <List title="From visit to enquiry" unit="People" rows={data.stages} />
        <List title="How far down the home page" unit="People" rows={data.sections} />
      </div>
      <section className="card" style={{ padding: 0 }}>
        <div className="card-head" style={{ padding: "20px 22px 0" }}>
          <h2>How far people read</h2>
          <p>People who got to each point of a post or project.</p>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Page</th>
                <th>A quarter</th>
                <th>Half</th>
                <th>Most</th>
                <th>The end</th>
              </tr>
            </thead>
            <tbody className="small">
              {data.reading.map((row) => (
                <tr key={row.page}>
                  <td className="clip" title={row.page}>
                    {row.page}
                  </td>
                  {row.reached.map((n, i) => (
                    <td key={i}>{num(n)}</td>
                  ))}
                </tr>
              ))}
              {data.reading.length === 0 && (
                <tr>
                  <td colSpan={5} className="empty">
                    Nobody read a post or project in this period.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
      <List title="What they clicked on your site" unit="Clicks" rows={data.clicks} />
    </>
  );
}

/** Makes links that tell you which post or message a visitor came from. */
async function Links() {
  const [links, stats] = await Promise.all([listLinks(), settle(getLinkStats())]);
  return (
    <section className="card">
      <div className="card-head">
        <h2>Links to share</h2>
        <p>Use a different one each time you post, and see here what it brought in.</p>
      </div>
      <form action={addLink} className="linkmaker">
        <select name="place" aria-label="Where you’re sharing it" required defaultValue="">
          <option value="" disabled>
            Where?
          </option>
          {Object.entries(PLACES).map(([key, { label }]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
        <select name="path" aria-label="Page to link to" required defaultValue="/contact">
          {sharePages().map((p) => (
            <option key={p.path} value={p.path}>
              {p.title}
            </option>
          ))}
        </select>
        <input type="text" name="note" aria-label="Note" placeholder="Note, e.g. r/SaaS comment" maxLength={120} />
        <Submit className="btn btn-primary" busy="Making it…">
          Make link
        </Submit>
      </form>
      {stats.error ? <Problem error={stats.error} /> : null}
      {links.length > 0 && (
        <div className="table-wrap" style={{ marginTop: 14 }}>
          <table>
            <thead>
              <tr>
                <th>Link</th>
                <th>Goes to</th>
                <th>Visits</th>
                <th>Stayed</th>
                <th>Enquiries</th>
              </tr>
            </thead>
            <tbody className="small">
              {links.map((link) => {
                const s = stats.data?.[link.code];
                return (
                  <tr key={link.code}>
                    <td>
                      <span className="btn-row">
                        <code>hitarthdesai.com/go/{link.code}</code>
                        <CopyButton text={`https://hitarthdesai.com/go/${link.code}`} />
                      </span>
                      <div className="muted">{[PLACES[link.place]?.label ?? link.place, link.note, ago(link.created_at)].filter(Boolean).join(" · ")}</div>
                    </td>
                    <td className="clip" title={link.path}>
                      {link.path === "/" ? "Home" : link.path}
                    </td>
                    <td>{num(s?.visits ?? 0)}</td>
                    <td>{num(s?.stayed ?? 0)}</td>
                    <td>{num(s?.enquiries ?? 0)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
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
