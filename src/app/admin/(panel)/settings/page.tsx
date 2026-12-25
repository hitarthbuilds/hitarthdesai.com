import { q } from "@/lib/engine/db";
import { getSettings } from "@/lib/engine/settings";
import { addSuppression, removeSuppression, updateSettings } from "../../actions";
import { Submit } from "../../client";
import { Flash, istHour, when } from "../../ui";

export const metadata = { title: "Settings" };

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const { ok, err } = await searchParams;
  const [s, suppressions] = await Promise.all([
    getSettings(),
    q<{ email: string; reason: string; created_at: string }>(`select * from suppressions order by created_at desc limit 200`),
  ]);

  return (
    <>
      <div className="adm-intro">
        <h1>Settings</h1>
        <p>How much to send, when, and what the emails say about you. Changes apply from the next run.</p>
      </div>
      <div className="stack">
        <Flash ok={ok} err={err} />

        <form action={updateSettings} className="stack">
          <section className="card">
            <fieldset>
              <legend>What the emails say</legend>
              <p className="muted small">The AI writes every email around this. It only mentions things that are on your résumé.</p>
              <label htmlFor="offer">Your offer</label>
              <textarea id="offer" name="offer" rows={4} defaultValue={s.offer} />
              <div className="row2">
                <div>
                  <label htmlFor="signature">Signature</label>
                  <textarea id="signature" name="signature" rows={3} defaultValue={s.signature} style={{ minHeight: 0 }} />
                </div>
                <div>
                  <label htmlFor="postalAddress">Postal address</label>
                  <textarea id="postalAddress" name="postalAddress" rows={3} defaultValue={s.postalAddress} style={{ minHeight: 0 }} />
                  <p className="hint">US anti-spam law asks for a real postal address in the footer; a PO box is fine.</p>
                </div>
              </div>
            </fieldset>
          </section>

          <section className="card">
            <fieldset>
              <legend>Sending</legend>
              <label className="check">
                <input type="checkbox" name="autoQueue" defaultChecked={s.autoQueue} />
                <span>
                  Send good fits automatically
                  <span className="hint" style={{ display: "block" }}>
                    Off means each email waits until you open the company and press Save and send.
                  </span>
                </span>
              </label>
              <label className="check">
                <input type="checkbox" name="weekdaysOnly" defaultChecked={s.weekdaysOnly} />
                <span>Only on weekdays</span>
              </label>
              <div className="row3">
                <div>
                  <label htmlFor="dailyCap">Most emails a day</label>
                  <input id="dailyCap" name="dailyCap" type="number" min={0} max={100} defaultValue={s.dailyCap} />
                  <p className="hint">Counts follow-ups too. Keep it low; Gmail flags accounts that send a lot.</p>
                </div>
                <div>
                  <label htmlFor="windowStartUtc">Start sending at (UTC hour)</label>
                  <input id="windowStartUtc" name="windowStartUtc" type="number" min={0} max={23} defaultValue={s.windowStartUtc} />
                  <p className="hint">= {istHour(s.windowStartUtc)} India time</p>
                </div>
                <div>
                  <label htmlFor="windowEndUtc">Stop sending at (UTC hour)</label>
                  <input id="windowEndUtc" name="windowEndUtc" type="number" min={0} max={24} defaultValue={s.windowEndUtc} />
                  <p className="hint">= {istHour(s.windowEndUtc)} India time. 13 to 21 UTC covers US mornings and European afternoons.</p>
                </div>
              </div>
              <label htmlFor="followUpDays">Follow-ups</label>
              <input id="followUpDays" name="followUpDays" type="text" defaultValue={s.followUpDays.join(", ")} style={{ maxWidth: 220 }} />
              <p className="hint">Days to wait before each follow-up, e.g. “4, 9”. Leave empty for no follow-ups. They stop as soon as someone replies.</p>
            </fieldset>
          </section>

          <section className="card">
            <fieldset>
              <legend>Who to contact</legend>
              <div className="row2">
                <div>
                  <label htmlFor="minScore">Only email companies scoring at least</label>
                  <input id="minScore" name="minScore" type="number" min={0} max={100} defaultValue={s.minScore} style={{ maxWidth: 140 }} />
                  <p className="hint">The AI scores each company 0–100 for how likely it is to hire you to build something for them.</p>
                </div>
                <div>
                  <label htmlFor="monthlyGoal">Income goal a month (₹)</label>
                  <input id="monthlyGoal" name="monthlyGoal" type="number" min={1000} step={1000} defaultValue={s.monthlyGoal} style={{ maxWidth: 180 }} />
                  <p className="hint">Home shows how far along you are.</p>
                </div>
                <div>
                  <label htmlFor="excludeCountries">Never contact companies based in</label>
                  <textarea id="excludeCountries" name="excludeCountries" rows={2} defaultValue={s.excludeCountries.join("\n")} style={{ minHeight: 0 }} />
                  <p className="hint">One country per line.</p>
                </div>
              </div>
            </fieldset>
            <details style={{ marginTop: 18 }}>
              <summary>Advanced</summary>
              <div className="row3">
                <div>
                  <label htmlFor="draftsPerDay">Companies the AI checks a day</label>
                  <input id="draftsPerDay" name="draftsPerDay" type="number" min={0} max={300} defaultValue={s.draftsPerDay} />
                  <p className="hint">Free with the built-in AI. About 5¢ each with your own Claude key.</p>
                </div>
                <div>
                  <label htmlFor="webLookupsPerDay">Web searches for missing addresses a day</label>
                  <input id="webLookupsPerDay" name="webLookupsPerDay" type="number" min={0} max={100} defaultValue={s.webLookupsPerDay} />
                  <p className="hint">Only with your own Claude key; about 10¢ each.</p>
                </div>
                <div>
                  <label htmlFor="perRun">Most emails per 15 minutes</label>
                  <input id="perRun" name="perRun" type="number" min={1} max={10} defaultValue={s.perRun} />
                  <p className="hint">Spreads sending out so it looks like a person.</p>
                </div>
              </div>
              <label htmlFor="keywords">A job post has to mention one of these</label>
              <textarea id="keywords" name="keywords" rows={4} defaultValue={s.keywords.join("\n")} style={{ minHeight: 0 }} />
              <p className="hint">One per line. Short ones like AI and ML are matched in capitals only.</p>
            </details>
          </section>

          <div>
            <Submit className="btn btn-primary btn-big" busy="Saving…">
              Save settings
            </Submit>
          </div>
        </form>

        <section className="card">
          <h2>Do-not-contact list</h2>
          <p className="muted small" style={{ marginBottom: 12 }}>
            Anyone who unsubscribes or bounces is added automatically. Nobody on this list is ever emailed.
          </p>
          <form action={addSuppression} className="btn-row" style={{ marginBottom: 12 }}>
            <input type="email" name="email" placeholder="name@company.com" required style={{ maxWidth: 320 }} />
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
      </div>
    </>
  );
}
