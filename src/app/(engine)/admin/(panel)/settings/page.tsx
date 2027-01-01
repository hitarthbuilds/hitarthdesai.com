import { q } from "@/lib/engine/db";
import { MAX_PASSKEYS, listPasskeys, sessionPasskey } from "@/lib/engine/passkeys";
import { rankerStatus } from "@/lib/engine/ranker";
import { getSettings } from "@/lib/engine/settings";
import { addSuppression, deletePasskey, removeSuppression, sendTest, updateSettings } from "../../actions";
import { Submit } from "../../client";
import { AddPasskey } from "../../passkey";
import { Flash, ago, istHour, when } from "../../ui";

export const metadata = { title: "Settings" };

type Run = { id: string; started_at: string; summary: string | null; error: string | null };

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const { ok, err } = await searchParams;
  const [mine, s, suppressions, passkeys, runs, ranker] = await Promise.all([
    sessionPasskey(),
    getSettings(),
    q<{ email: string; reason: string; created_at: string }>(`select * from suppressions order by created_at desc limit 200`),
    listPasskeys(),
    q<Run>(`select id, started_at, summary, error from runs where coalesce(summary, '') <> '' or error is not null order by started_at desc limit 12`),
    rankerStatus(),
  ]);

  return (
    <>
      <header className="now-head">
        <div>
          <h1>Settings</h1>
        </div>
      </header>
      <div className="stack">
        <Flash ok={ok} err={err} />

        <form action={updateSettings} className="set">
          <div className="stack">
            <section className="card" id="emails">
              <fieldset>
                <legend>What the emails say</legend>
                <label htmlFor="offer">Your offer</label>
                <textarea id="offer" name="offer" rows={4} defaultValue={s.offer} />
                <div className="row2">
                  <div>
                    <label htmlFor="signature">Signature</label>
                    <textarea id="signature" name="signature" rows={3} defaultValue={s.signature} className="short" />
                  </div>
                  <div>
                    <label htmlFor="postalAddress">Postal address</label>
                    <textarea id="postalAddress" name="postalAddress" rows={3} defaultValue={s.postalAddress} className="short" title="US anti-spam law asks for a real postal address in the footer" />
                  </div>
                </div>
              </fieldset>
            </section>

            <section className="card" id="sending">
              <fieldset>
                <legend>Sending</legend>
                <label className="check" title="Off means each email waits until you open the company and press Save and send">
                  <input type="checkbox" name="autoQueue" defaultChecked={s.autoQueue} />
                  <span>Send good fits automatically</span>
                </label>
                <label className="check">
                  <input type="checkbox" name="weekdaysOnly" defaultChecked={s.weekdaysOnly} />
                  <span>Only on weekdays</span>
                </label>
                <div className="row3">
                  <div>
                    <label htmlFor="dailyCap">Most emails a day</label>
                    <input id="dailyCap" name="dailyCap" type="number" min={0} max={100} defaultValue={s.dailyCap} title="Counts follow-ups too" />
                  </div>
                  <div>
                    <label htmlFor="windowStartUtc">Start at (UTC hour)</label>
                    <input id="windowStartUtc" name="windowStartUtc" type="number" min={0} max={23} defaultValue={s.windowStartUtc} />
                    <p className="hint">{istHour(s.windowStartUtc)} in India</p>
                  </div>
                  <div>
                    <label htmlFor="windowEndUtc">Stop at (UTC hour)</label>
                    <input id="windowEndUtc" name="windowEndUtc" type="number" min={0} max={24} defaultValue={s.windowEndUtc} />
                    <p className="hint">{istHour(s.windowEndUtc)} in India</p>
                  </div>
                </div>
                <label htmlFor="followUpDays">Follow up after (days)</label>
                <input id="followUpDays" name="followUpDays" type="text" defaultValue={s.followUpDays.join(", ")} className="narrow" placeholder="4, 9" title="Empty means no follow-ups" />
              </fieldset>
            </section>

            <section className="card" id="who">
              <fieldset>
                <legend>Who to contact</legend>
                <div className="row2">
                  <div>
                    <label htmlFor="minScore">Lowest fit score to email</label>
                    <input id="minScore" name="minScore" type="number" min={0} max={100} defaultValue={s.minScore} className="narrow" />
                  </div>
                  <div>
                    <label htmlFor="monthlyGoal">Income goal a month (₹)</label>
                    <input id="monthlyGoal" name="monthlyGoal" type="number" min={1000} step={1000} defaultValue={s.monthlyGoal} className="narrow" />
                  </div>
                </div>
                <label htmlFor="excludeCountries">Never contact companies in</label>
                <textarea id="excludeCountries" name="excludeCountries" rows={2} defaultValue={s.excludeCountries.join("\n")} className="short" placeholder="One country per line" />
              </fieldset>
              <details className="more">
                <summary>Advanced</summary>
                <div className="row3">
                  <div>
                    <label htmlFor="draftsPerDay">Posts the AI reads a day</label>
                    <input id="draftsPerDay" name="draftsPerDay" type="number" min={0} max={300} defaultValue={s.draftsPerDay} />
                  </div>
                  <div>
                    <label htmlFor="webLookupsPerDay">Address searches a day</label>
                    <input id="webLookupsPerDay" name="webLookupsPerDay" type="number" min={0} max={100} defaultValue={s.webLookupsPerDay} title="Only with your own Claude key" />
                  </div>
                  <div>
                    <label htmlFor="perRun">Most emails per 15 minutes</label>
                    <input id="perRun" name="perRun" type="number" min={1} max={10} defaultValue={s.perRun} />
                  </div>
                </div>
                <label htmlFor="keywords">A post must mention one of</label>
                <textarea id="keywords" name="keywords" rows={4} defaultValue={s.keywords.join("\n")} className="short" placeholder="One per line" />
              </details>
            </section>
          </div>

          <aside className="set-rail">
            <Submit className="btn btn-go btn-big" busy="Saving…">
              Save settings
            </Submit>
            <nav aria-label="Sections">
              <a href="#emails">Emails</a>
              <a href="#sending">Sending</a>
              <a href="#who">Who to contact</a>
              <a href="#passkeys">Passkeys</a>
              <a href="#blocked">Do not contact</a>
              <a href="#log">Engine log</a>
            </nav>
          </aside>
        </form>

        <div className="set">
          <div className="stack">
            <section className="card" id="passkeys">
              <div className="card-head">
                <h2>Passkeys</h2>
                <p>
                  {passkeys.length} of {MAX_PASSKEYS}
                </p>
              </div>
              <ul className="rows">
                {passkeys.map((p) => (
                  <li key={p.id}>
                    <span className="grow">
                      <strong>{p.name || "Passkey"}</strong>{" "}
                      <span className="muted small">
                        added {ago(p.created_at)} · {p.used_at ? `used ${ago(p.used_at)}` : "not used yet"}
                        {p.id === mine && " · you’re signed in with this one"}
                      </span>
                    </span>
                    {passkeys.length > 1 && (
                      <form action={deletePasskey}>
                        <input type="hidden" name="id" value={p.id} />
                        <Submit className="btn btn-quiet btn-danger" busy="Removing…">
                          {p.id === mine ? "Remove and sign out" : "Remove"}
                        </Submit>
                      </form>
                    )}
                  </li>
                ))}
                {passkeys.length === 0 && <li className="empty">None yet.</li>}
              </ul>
              {passkeys.length < MAX_PASSKEYS && (
                <div className="btn-row form-end">
                  <AddPasskey />
                </div>
              )}
            </section>

            <section className="card" id="blocked">
              <h2>Do not contact</h2>
              <form action={addSuppression} className="search form-top">
                <input type="email" name="email" placeholder="name@company.com" aria-label="Address to block" required />
                <Submit className="btn" busy="Adding…">
                  Add
                </Submit>
              </form>
              <ul className="rows small">
                {suppressions.map((row) => (
                  <li key={row.email}>
                    <span className="grow">
                      {row.email}{" "}
                      <span className="muted">
                        · {row.reason === "manual" ? "added by you" : row.reason} · {when(row.created_at)}
                      </span>
                    </span>
                    <form action={removeSuppression}>
                      <input type="hidden" name="email" value={row.email} />
                      <Submit className="btn btn-quiet" busy="Removing…">
                        Remove
                      </Submit>
                    </form>
                  </li>
                ))}
                {suppressions.length === 0 && <li className="empty">Nobody yet.</li>}
              </ul>
            </section>

            <details className="card" id="log">
              <summary>Engine log</summary>
              <div className="fold">
                <form action={sendTest} className="btn-row">
                  <Submit className="btn" busy="Sending…">
                    Send me a test email
                  </Submit>
                </form>
                <ul className="feed">
                  {runs.map((run) => (
                    <li key={run.id}>
                      <time>{ago(run.started_at)}</time>
                      <div>
                        {run.summary}
                        {run.error && <div className="bad-text">{run.error}</div>}
                      </div>
                    </li>
                  ))}
                  {runs.length === 0 && <li className="empty">Nothing yet.</li>}
                </ul>
                <p className="muted small">{ranker}</p>
              </div>
            </details>
          </div>
        </div>
      </div>
    </>
  );
}
