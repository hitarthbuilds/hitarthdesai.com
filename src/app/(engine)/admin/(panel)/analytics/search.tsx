import { Suspense, type ReactNode } from "react";
import {
  GscError,
  MIN_IMPRESSIONS,
  SEARCH_DAYS,
  SETTLE_DAYS,
  getSearchPages,
  getSearchPlaces,
  getSearchQueries,
  getSearchTotals,
  getSitemaps,
  gscConfigured,
  gscSite,
  gscSiteInUse,
  pageLabel,
  siteHost,
  type Day,
  type GscProblem,
  type Metrics,
  type Opportunity,
  type Pages,
  type Places,
  type Queries,
  type Sitemap,
  type Span,
  type Totals,
} from "@/lib/gsc";
import { VERCEL_ENV, ext, num, pct, rate, settle } from "./parts";

const date = (iso: string, year = false) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", day: "numeric", month: "short", year: year ? "numeric" : undefined });
const weekday = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" });
const between = ({ start, end }: Span) => `${date(start)} to ${date(end, true)}`;
/** When Google was handed or fetched a sitemap, in Indian time like the rest of the panel. */
const stamp = (iso: string) => {
  const at = new Date(iso);
  return Number.isNaN(at.getTime()) ? "Unknown" : at.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });
};
/** An average position; a dash when nobody saw it, so there is none. */
const place = (position: number) => (position > 0 ? position.toFixed(1) : "–");
const ctr = (m: Metrics) => rate(m.clicks, m.impressions);
const count = (n: number, one: string) => `${num(n)} ${Math.round(n) === 1 ? one : `${one}s`}`;
const linkable = (url: string) => /^https?:\/\//.test(url);
const inConsole = (page: string, site: string) => `https://search.google.com/search-console/${page}?resource_id=${encodeURIComponent(site)}`;
const CLOUD_API = "https://console.cloud.google.com/apis/library/searchconsole.googleapis.com";

/** How the site does in Google Search, from Search Console: what it is found for, by whom, and what is worth fixing first. */
export function Search() {
  if (!gscConfigured()) return <Setup />;
  return (
    <Suspense fallback={<section className="card empty">Loading from Google Search Console…</section>}>
      <Report />
    </Suspense>
  );
}

/** Problems that reloading won't cure: each has its own set of steps. */
const FIXES: GscProblem[] = ["key", "api", "access", "site"];

async function Report() {
  // The headline figures and the countries are read together: the last tile needs both.
  const [totals, places] = await Promise.all([settle(getSearchTotals()), settle(getSearchPlaces())]);
  if (totals.error instanceof GscError && FIXES.includes(totals.error.kind)) return <Fix error={totals.error} />;
  // Two separate reports failing means Google can't be reached at all: say so once, not once a section.
  if (!totals.data && !places.data) return <Problem error={totals.error} />;
  const site = await gscSiteInUse();
  const host = siteHost(site);
  const sitemaps = (
    <Part load={getSitemaps} wait="Checking what Google has read…">
      {(maps) => <Sitemaps maps={maps} site={site} host={host} />}
    </Part>
  );
  if (totals.data && !totals.data.now.impressions && !totals.data.before.impressions) {
    return (
      <>
        <section className="card empty">
          <p>
            Google hasn’t shown {host} to anyone between {date(totals.data.span.before.start)} and {date(totals.data.span.now.end, true)}, or hasn’t counted it yet.
          </p>
          <p className="small" style={{ marginTop: 8 }}>
            A property that was only just added takes a few days to fill. Until then, check below that Google has read the sitemap.
          </p>
        </section>
        {sitemaps}
      </>
    );
  }
  return (
    <>
      {totals.data ? <Headline totals={totals.data} places={places.data} site={site} /> : <Problem error={totals.error} />}
      <Part load={getSearchQueries} wait="Looking for searches worth chasing…" quiet>
        {(queries) => (
          <Chances
            title="Searches worth chasing"
            list={queries.opportunities}
            host={host}
            none={`No search seen ${MIN_IMPRESSIONS} times or more sits between positions 5 and 20, or is clicked much less than is usual for its place.`}
          />
        )}
      </Part>
      <Part load={getSearchPages} wait="Looking for pages worth improving…" quiet>
        {(pages) => (
          <Chances
            title="Pages worth improving"
            list={pages.opportunities}
            host={host}
            none={`No page seen ${MIN_IMPRESSIONS} times or more sits between positions 5 and 20, or is clicked much less than is usual for its place.`}
          />
        )}
      </Part>
      <div className="grid2">
        <Part load={getSearchQueries} wait="Telling your name from the rest…" quiet>
          {(queries) => <Figures title="Your name against everything else" note={`${num(queries.listed)} different ${queries.listed === 1 ? "search" : "searches"}`} rows={nameRows(queries)} empty="Google listed no searches in this period." />}
        </Part>
        {places.data ? <Figures title="Outside India against India" note="By where the search was made" rows={indiaRows(places.data)} empty="Google placed no searches in this period." /> : <Problem error={places.error} />}
      </div>
      <Part load={getSearchQueries} wait="Loading what you’re found for…">
        {(queries) => <TopSearches queries={queries} host={host} />}
      </Part>
      <Part load={getSearchPages} wait="Loading the pages Google shows…">
        {(pages) => <TopPages pages={pages} host={host} />}
      </Part>
      {places.data && (
        <div className="grid2">
          <Figures title="Countries" note="Most clicked first" rows={places.data.countries.map((row) => ({ name: row.name, now: row }))} empty="Google placed no searches in this period." />
          <Figures title="What they searched on" note={between(places.data.span.now)} rows={places.data.devices.map((row) => ({ name: row.name, now: row }))} empty="Nothing in this period." />
        </div>
      )}
      {sitemaps}
    </>
  );
}

/** One report in its own boundary: it arrives when it is ready, and if it fails the rest of the page still stands. A quiet one leaves the saying so to the same report's other section. */
function Part<T>({ load, wait, quiet, children }: { load: () => Promise<T>; wait: string; quiet?: boolean; children: (data: T) => ReactNode }) {
  return (
    <Suspense fallback={<section className="card empty">{wait}</section>}>
      <Loaded load={load} quiet={quiet} show={children} />
    </Suspense>
  );
}

async function Loaded<T>({ load, quiet, show }: { load: () => Promise<T>; quiet?: boolean; show: (data: T) => ReactNode }) {
  const { data, error } = await settle(load());
  if (!data) return quiet ? null : <Problem error={error} />;
  return <>{show(data)}</>;
}

function Problem({ error }: { error: unknown }) {
  if (!(error instanceof GscError)) console.error("[gsc]", error);
  return <div className="notice notice-bad">{error instanceof GscError ? error.message : "Couldn’t reach Google Search Console. Reload in a minute."}</div>;
}

/**
 * How a figure moved against the 28 days before. The arrow points up when it got better, so a
 * position that went from 11 to 8 is up three places.
 */
function Moved({ now, before, as = "percent" }: { now: number; before: number; as?: "percent" | "points" | "places" }) {
  if (!(before > 0) || (as === "places" && !(now > 0))) return null;
  const tenth = (n: number) => Math.round(n * 10) / 10;
  const gain = as === "percent" ? Math.round(((now - before) / before) * 100) : as === "points" ? tenth(now - before) : tenth(before - now);
  if (!gain) return null;
  const size = Math.abs(gain);
  return (
    <em className={gain > 0 ? "up" : "down"}>
      {gain > 0 ? "↑" : "↓"} {as === "percent" ? `${size}%` : as === "points" ? `${size} pts` : `${size} ${size === 1 ? "place" : "places"}`}
    </em>
  );
}

function Headline({ totals, places, site }: { totals: Totals; places: Places | null; site: string }) {
  const { now, before, span } = totals;
  // Of the searches Google could place, the share made outside India.
  const abroad = (at: "now" | "before") => (places ? { part: places.abroad[at].impressions, whole: places.abroad[at].impressions + places.india[at].impressions } : { part: 0, whole: 0 });
  const share = ({ part, whole }: { part: number; whole: number }) => (whole > 0 ? (part / whole) * 100 : 0);
  return (
    <>
      <section className="stats" id="search-tiles">
        <div>
          <span>Clicks</span>
          <b>{num(now.clicks)}</b>
          <span>
            <Moved now={now.clicks} before={before.clicks} />
            was {num(before.clicks)}
          </span>
        </div>
        <div>
          <span>Impressions</span>
          <b>{num(now.impressions)}</b>
          <span>
            <Moved now={now.impressions} before={before.impressions} />
            was {num(before.impressions)}
          </span>
        </div>
        <div>
          <span>Click-through rate</span>
          <b>{ctr(now)}</b>
          <span>
            <Moved as="points" now={now.ctr * 100} before={before.ctr * 100} />
            was {ctr(before)}
          </span>
        </div>
        <div>
          <span>Average position</span>
          <b>{place(now.position)}</b>
          <span>
            <Moved as="places" now={now.position} before={before.position} />
            was {place(before.position)}
          </span>
        </div>
        <div>
          <span>Seen outside India</span>
          <b>{pct(abroad("now").part, abroad("now").whole)}</b>
          <span>
            {places ? (
              <>
                <Moved as="points" now={share(abroad("now"))} before={share(abroad("before"))} />
                was {pct(abroad("before").part, abroad("before").whole)}
              </>
            ) : (
              "Countries didn’t load"
            )}
          </span>
        </div>
      </section>

      <p className="model-note">
        Google Search, {between(span.now)}, against the {SEARCH_DAYS} days before ({between(span.before)}). Google goes on revising a day for two or three days, so the latest {SETTLE_DAYS} are left out.{" "}
        <a href={inConsole("performance/search-analytics", site)} {...ext}>
          Open Search Console
        </a>
      </p>

      <section className="card">
        <div className="card-head">
          <h2>Times seen in Google, a day</h2>
          <p>{between(span.now)}</p>
        </div>
        <DayChart days={totals.days} />
      </section>
    </>
  );
}

function DayChart({ days }: { days: Day[] }) {
  const max = Math.max(0, ...days.map((d) => d.impressions));
  if (!max) return <p className="empty">Nobody saw the site in Google in this period.</p>;
  return (
    <>
      <div className="daychart">
        <span className="daychart-max">{num(max)}</span>
        {days.map((d) => (
          <div key={d.date} className="daychart-day" tabIndex={0} aria-label={`${weekday(d.date)}: seen ${num(d.impressions)} times, ${count(d.clicks, "click")}`}>
            <i style={{ height: `${(d.impressions / max) * 100}%` }} />
            <span className="daychart-tip">
              <b>{num(d.impressions)}</b> seen · {count(d.clicks, "click")} · {weekday(d.date)}
            </span>
          </div>
        ))}
      </div>
      <div className="daychart-axis">
        <span>{weekday(days[0].date)}</span>
        <span>{weekday(days[days.length - 1].date)}</span>
      </div>
      <details className="small" style={{ marginTop: 10 }}>
        <summary>Show as a table</summary>
        <table>
          <thead>
            <tr>
              <th>Day</th>
              <th>Impressions</th>
              <th>Clicks</th>
            </tr>
          </thead>
          <tbody>
            {days.toReversed().map((d) => (
              <tr key={d.date}>
                <td>{weekday(d.date)}</td>
                <td>{num(d.impressions)}</td>
                <td>{num(d.clicks)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  );
}

/** Searches or pages that are seen but not clicked, most valuable first, each with what to do about it. */
function Chances({ title, list, host, none }: { title: string; list: Opportunity[]; host: string; none: string }) {
  return (
    <section className="card">
      <div className="card-head">
        <h2>{title}</h2>
        <p>Clicks it could add in {SEARCH_DAYS} days</p>
      </div>
      <ul className="rows">
        {list.map((item) => (
          <li key={item.name}>
            <span className="grow">
              <strong>{item.of === "page" ? pageLabel(item.name, host) : item.name}</strong>
              <span className="muted small">
                {" "}
                · position {place(item.position)} · seen {num(item.impressions)} times · {count(item.clicks, "click")} ({ctr(item)})
              </span>
              <span style={{ display: "block", marginTop: 2 }}>{item.advice}</span>
            </span>
            <b className="hit" title={`About ${count(item.worth, "more click")} in ${SEARCH_DAYS} days, if this worked`}>
              +{num(item.worth)}
            </b>
          </li>
        ))}
        {list.length === 0 && <li className="empty">{none}</li>}
      </ul>
      {list.length > 0 && (
        <p className="small muted" style={{ marginTop: 14 }}>
          The figure is an estimate, there to put these in order: the times each is seen now, clicked as often as is usual for the place it could reach.
        </p>
      )}
    </section>
  );
}

type Line = { name: string; note?: string; now: Metrics; before?: Metrics };

const nameRows = (queries: Queries): Line[] => {
  const rows: Line[] = [
    { name: "Your name", now: queries.brand.now, before: queries.brand.before },
    { name: "Everything else", now: queries.other.now, before: queries.other.before },
  ];
  const { hidden } = queries;
  if (hidden && (hidden.clicks > 0 || hidden.impressions > 0)) {
    rows.push({ name: "Not listed by Google", note: "Rare searches it keeps private", now: { ...hidden, ctr: 0, position: 0 } });
  }
  return rows;
};

const indiaRows = (places: Places): Line[] => {
  const rows: Line[] = [
    { name: "Outside India", now: places.abroad.now, before: places.abroad.before },
    { name: "India", now: places.india.now, before: places.india.before },
  ];
  if (places.unknown.impressions > 0) rows.push({ name: "Place unknown", now: places.unknown });
  return rows;
};

/** A short table of clicks, impressions, rate and position, a row to each side of a split; under a name, what it was in the 28 days before. */
function Figures({ title, note, rows, empty }: { title: string; note: string; rows: Line[]; empty: string }) {
  return (
    <section className="card" style={{ padding: 0 }}>
      <div className="card-head card-head-in">
        <h2>{title}</h2>
        <p>{note}</p>
      </div>
      <table className="rates">
        <thead>
          <tr>
            <th />
            <th>Clicks</th>
            <th>Impressions</th>
            <th className="count">CTR</th>
            <th>Position</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.name}>
              <td>
                {row.name}
                {row.note && <div className="small muted">{row.note}</div>}
                {row.before && (
                  <div className="small muted">
                    Before: {count(row.before.clicks, "click")} · {num(row.before.impressions)} seen
                  </div>
                )}
              </td>
              <td>{num(row.now.clicks)}</td>
              <td>{num(row.now.impressions)}</td>
              <td className="count">{ctr(row.now)}</td>
              <td>{place(row.now.position)}</td>
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={5} className="empty">
                {empty}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </section>
  );
}

function TopSearches({ queries, host }: { queries: Queries; host: string }) {
  return (
    <section className="card" style={{ padding: 0 }} id="searches">
      <div className="card-head card-head-in">
        <h2>What you’re found for</h2>
        <p>{between(queries.span.now)}</p>
      </div>
      <div className="table-wrap">
        <table className="tbl-stack">
          <thead>
            <tr>
              <th>Search</th>
              <th>Clicks</th>
              <th>Impressions</th>
              <th>CTR</th>
              <th>Position</th>
              <th>Page shown</th>
            </tr>
          </thead>
          <tbody>
            {queries.top.map((row) => (
              <tr key={row.name}>
                <td className="clip" title={row.name}>
                  <strong>{row.name}</strong>
                  {row.brand && <span className="muted small"> · your name</span>}
                </td>
                <td data-label="Clicks">{num(row.clicks)}</td>
                <td data-label="Impressions">{num(row.impressions)}</td>
                <td data-label="CTR">{ctr(row)}</td>
                <td data-label="Position">
                  <span>
                    {place(row.position)}
                    {row.was > 0 && <span className="muted"> · was {place(row.was)}</span>}
                  </span>
                </td>
                <td className="clip" data-label="Page shown" title={row.page || undefined}>
                  {linkable(row.page) ? (
                    <a href={row.page} {...ext}>
                      {pageLabel(row.page, host)}
                    </a>
                  ) : (
                    <span className="muted">–</span>
                  )}
                </td>
              </tr>
            ))}
            {queries.top.length === 0 && (
              <tr>
                <td colSpan={6} className="empty">
                  Google listed no searches in this period.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function TopPages({ pages, host }: { pages: Pages; host: string }) {
  return (
    <section className="card" style={{ padding: 0 }} id="pages">
      <div className="card-head card-head-in">
        <h2>The pages Google shows</h2>
        <p>Most clicked first</p>
      </div>
      <div className="table-wrap">
        <table className="tbl-stack">
          <thead>
            <tr>
              <th>Page</th>
              <th>Clicks</th>
              <th>Impressions</th>
              <th>CTR</th>
              <th>Position</th>
            </tr>
          </thead>
          <tbody>
            {pages.top.map((row) => (
              <tr key={row.name}>
                <td className="clip" title={row.name}>
                  {linkable(row.name) ? (
                    <a href={row.name} {...ext}>
                      <strong>{pageLabel(row.name, host)}</strong>
                    </a>
                  ) : (
                    <strong>{row.name}</strong>
                  )}
                </td>
                <td data-label="Clicks">{num(row.clicks)}</td>
                <td data-label="Impressions">{num(row.impressions)}</td>
                <td data-label="CTR">{ctr(row)}</td>
                <td data-label="Position">{place(row.position)}</td>
              </tr>
            ))}
            {pages.top.length === 0 && (
              <tr>
                <td colSpan={5} className="empty">
                  Google showed no page in this period.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

const STATE: Record<Sitemap["state"], string> = { errors: "pill-bad", waiting: "pill-warn", warnings: "pill-warn", read: "pill-good" };

function Sitemaps({ maps, site, host }: { maps: Sitemap[]; site: string; host: string }) {
  const state = (map: Sitemap) =>
    map.state === "errors"
      ? `${count(map.errors, "error")}${map.warnings ? ` · ${count(map.warnings, "warning")}` : ""}`
      : map.state === "waiting"
        ? "Waiting to be read"
        : map.state === "warnings"
          ? count(map.warnings, "warning")
          : "Read";
  return (
    <section className="card" style={{ padding: 0 }} id="sitemaps">
      <div className="card-head card-head-in">
        <h2>Sitemaps Google has been given</h2>
        <a className="small" href={inConsole("sitemaps", site)} {...ext}>
          Open in Search Console
        </a>
      </div>
      <div className="table-wrap">
        <table className="tbl-stack">
          <thead>
            <tr>
              <th>Sitemap</th>
              <th>Submitted</th>
              <th>Last read by Google</th>
              <th>Addresses listed</th>
              <th>State</th>
            </tr>
          </thead>
          <tbody>
            {maps.map((map) => (
              <tr key={map.path}>
                <td className="clip" title={map.path}>
                  <strong>{pageLabel(map.path, host)}</strong>
                </td>
                <td data-label="Submitted">{map.submitted ? stamp(map.submitted) : <span className="muted">–</span>}</td>
                <td data-label="Last read">{map.read ? stamp(map.read) : <span className="muted">Not yet</span>}</td>
                <td data-label="Addresses">{num(map.urls)}</td>
                <td data-label="State">
                  <span className={`pill ${STATE[map.state]}`}>{state(map)}</span>
                </td>
              </tr>
            ))}
            {maps.length === 0 && (
              <tr>
                <td colSpan={5} className="empty">
                  No sitemap has been submitted for this property. In Search Console, open Sitemaps and submit https://{host}/sitemap.xml.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

type Step = { title: string; body: ReactNode };

function Steps({ title, note, steps }: { title: string; note: string; steps: Step[] }) {
  return (
    <section className="card">
      <div className="card-head">
        <h2>{title}</h2>
        <p>{note}</p>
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

const vercel = (
  <a href={VERCEL_ENV} {...ext}>
    Vercel’s environment variables
  </a>
);

/** Google answered, and said no: the steps that put it right. */
function Fix({ error }: { error: GscError }) {
  const { site, email, sites } = error;
  const users = (
    <a href={inConsole("users", site)} {...ext}>
      Search Console
    </a>
  );
  const addUser = (
    <>
      Press Add user and paste <code>{email}</code>. For Permission, Restricted is enough: it can read the figures and change nothing.
    </>
  );
  if (error.kind === "access") {
    return (
      <Steps
        title="Let the panel read Search Console"
        note={`Google refused access to ${site}`}
        steps={[
          { title: "Open the property’s users.", body: <>In {users}, choose the property, then Settings → Users and permissions.</> },
          { title: "Add the panel’s account.", body: addUser },
          {
            title: "Reload this page.",
            body: (
              <>
                Access starts within a minute or two. The panel looks for the domain property first and for the address property (<code>https://{siteHost(site) || "example.com"}/</code>) second, so either kind works. Set <code>GSC_SITE_URL</code> in {vercel} only if yours has another name.
              </>
            ),
          },
        ]}
      />
    );
  }
  if (error.kind === "site") {
    const steps: Step[] = [
      {
        title: "Check how Search Console names it.",
        body: (
          <>
            The panel asked for <code>{site}</code>. A property has one of two kinds of name: a domain property is <code>sc-domain:example.com</code>, and a URL-prefix property is its address with the closing slash, <code>https://example.com/</code>. The list at the top left of Search Console shows which yours is.
          </>
        ),
      },
    ];
    if (sites.length > 0) {
      steps.push({
        title: "Use one the panel can already read.",
        body: (
          <>
            Its account can read{" "}
            {sites.map((name, i) => (
              <span key={name}>
                {i > 0 && ", "}
                <code>{name}</code>
              </span>
            ))}
            .
          </>
        ),
      });
    } else if (email) {
      steps.push({ title: "If the name is right, add the panel’s account to it.", body: <>In {users} → Settings → Users and permissions. {addUser}</> });
    }
    steps.push({
      title: "Set GSC_SITE_URL and redeploy.",
      body: (
        <>
          In {vercel} (Production), set <code>GSC_SITE_URL</code> to the property’s name, exactly as above.
        </>
      ),
    });
    return <Steps title="That Search Console property wasn’t found" note={`Tried ${site}`} steps={steps} />;
  }
  if (error.kind === "api") {
    return (
      <Steps
        title="Turn on the Search Console API"
        note="It is off in your Google Cloud project"
        steps={[
          {
            title: "Enable it.",
            body: (
              <>
                Open the{" "}
                <a href={CLOUD_API} {...ext}>
                  Google Search Console API
                </a>{" "}
                in Google Cloud, pick the project the service account belongs to, and press Enable.
              </>
            ),
          },
          { title: "Wait a few minutes, then reload this page.", body: "Google takes a little while to switch it on." },
        ]}
      />
    );
  }
  return <Problem error={error} />;
}

/** No key at all: the same service account as the Visitors view, from the beginning. */
function Setup() {
  const site = gscSite();
  return (
    <Steps
      title="Connect Google Search Console"
      note="What people search to find you, and where you rank"
      steps={[
        {
          title: "Turn on the Search Console API.",
          body: (
            <>
              Open the{" "}
              <a href={CLOUD_API} {...ext}>
                Google Search Console API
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
              , create one (any name, no roles), then open it → Keys → Add key → JSON. A file downloads. Treat it like a password. The Visitors view uses the same key.
            </>
          ),
        },
        {
          title: "Let it read Search Console.",
          body: (
            <>
              In{" "}
              <a href={inConsole("users", site)} {...ext}>
                Search Console
              </a>{" "}
              → Settings → Users and permissions, press Add user and paste the service account’s email address (the <code>client_email</code> line of the file). Restricted is enough.
            </>
          ),
        },
        {
          title: "Add the key to Vercel and redeploy.",
          body: (
            <>
              In {vercel} (Production), set <code>GA4_SERVICE_ACCOUNT</code> to everything inside the JSON file. The panel reads <code>{site}</code>, or the address property (<code>https://{siteHost(site) || "example.com"}/</code>) if that is the one the account can read. Set <code>GSC_SITE_URL</code> only if yours has another name.
            </>
          ),
        },
      ]}
    />
  );
}
