import { listTestimonials, TESTIMONIAL_PROJECTS, type Testimonial } from "@/lib/testimonials";
import { addTestimonial, deleteTestimonial, moveTestimonial, saveTestimonial, showTestimonial } from "../../actions";
import { Submit } from "../../client";
import { Flash, ago } from "../../ui";

export const metadata = { title: "Testimonials" };

const projectName = (slug: string | null) => TESTIMONIAL_PROJECTS.find((p) => p.slug === slug)?.name ?? null;

/** The fields of one testimonial, for the form that adds one and the forms that edit them. */
function Fields({ t, k }: { t?: Testimonial; k: string }) {
  return (
    <>
      <label htmlFor={`quote-${k}`}>What they said</label>
      <textarea id={`quote-${k}`} name="quote" rows={5} required minLength={10} maxLength={1500} defaultValue={t?.quote} placeholder="Their words, without quotation marks" />
      <div className="row2">
        <div>
          <label htmlFor={`name-${k}`}>Name</label>
          <input id={`name-${k}`} name="name" type="text" required maxLength={80} defaultValue={t?.name} autoComplete="off" />
        </div>
        <div>
          <label htmlFor={`role-${k}`}>Role</label>
          <input id={`role-${k}`} name="role" type="text" maxLength={120} defaultValue={t?.role} placeholder="Founder" autoComplete="off" />
        </div>
      </div>
      <div className="row2">
        <div>
          <label htmlFor={`project-${k}`}>Project</label>
          <select id={`project-${k}`} name="project" defaultValue={projectName(t?.project ?? null) ? (t?.project ?? "") : ""} title="The site shows a testimonial in its client’s colours, on the home page and on that client’s page, so it needs a project to appear">
            <option value="">None (kept here, not shown on the site)</option>
            {TESTIMONIAL_PROJECTS.map((p) => (
              <option key={p.slug} value={p.slug}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`company-${k}`}>Company</label>
          <input id={`company-${k}`} name="company" type="text" maxLength={80} defaultValue={t?.company} autoComplete="off" placeholder="Empty uses the project’s name" />
        </div>
      </div>
    </>
  );
}

export default async function TestimonialsPage({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const { ok, err } = await searchParams;
  const all = await listTestimonials();
  // Published and filed under one of the builds: only those have a place on the site.
  const shown = (t: Testimonial) => t.published && !!projectName(t.project);
  const live = all.filter(shown).length;

  return (
    <>
      <header className="now-head">
        <div>
          <h1>Testimonials</h1>
        </div>
        {all.length > 0 && (
          <p className="tm-count">
            <span>
              <b>{live} on the site</b>
              {all.length - live > 0 && <>, {all.length - live} hidden</>}
            </span>
            {live > 0 && (
              <a className="btn" href="/#voices" target="_blank" rel="noreferrer">
                View ↗
              </a>
            )}
          </p>
        )}
      </header>
      <div className="stack">
        <Flash ok={ok} err={err} />

        <section className="card">
          <form action={addTestimonial}>
            <fieldset>
              <legend>Add a testimonial</legend>
              <Fields k="new" />
            </fieldset>
            <div className="btn-row" style={{ marginTop: 14 }}>
              <Submit className="btn btn-primary" name="intent" value="publish" busy="Publishing…">
                Publish on the site
              </Submit>
              <Submit className="btn" name="intent" value="draft" busy="Saving…">
                Save, keep hidden
              </Submit>
            </div>
          </form>
        </section>

        {all.length === 0 && (
          <p className="card empty">No testimonials yet.</p>
        )}

        {all.map((t, i) => (
          <section className={`card ${t.published ? "" : "tm-off"}`} key={`${t.id}-${t.updated_at}`}>
            <div className="card-head">
              <h2>
                {i + 1}. {t.name}
              </h2>
              <span className={`pill ${shown(t) ? "pill-good" : ""}`}>{shown(t) ? "On the site" : t.published ? "Published, needs a project" : "Hidden"}</span>
            </div>
            <p className="tm-quote">{t.quote}</p>
            <p className="tm-who">
              <b>{t.name}</b>
              {[t.role, t.company || projectName(t.project)].filter(Boolean).length > 0 && <>, {[t.role, t.company || projectName(t.project)].filter(Boolean).join(", ")}</>}
              <span className="muted"> · changed {ago(t.updated_at)}</span>
            </p>

            <details className="tm-edit">
              <summary>Edit</summary>
              <form action={saveTestimonial}>
                <input type="hidden" name="id" value={t.id} />
                <Fields t={t} k={t.id} />
                <div className="btn-row" style={{ marginTop: 14 }}>
                  <Submit className="btn btn-primary" name="intent" value="save" busy="Saving…">
                    Save changes
                  </Submit>
                </div>
              </form>
            </details>

            <div className="tm-foot">
              <div className="btn-row">
                <form action={showTestimonial}>
                  <input type="hidden" name="id" value={t.id} />
                  {t.published ? (
                    <Submit className="btn" name="intent" value="hide" busy="Hiding…">
                      Hide from the site
                    </Submit>
                  ) : (
                    <Submit className="btn btn-go" name="intent" value="publish" busy="Publishing…">
                      Publish on the site
                    </Submit>
                  )}
                </form>
                <form action={moveTestimonial}>
                  <input type="hidden" name="id" value={t.id} />
                  <Submit className="btn btn-quiet" name="intent" value="up" busy="Moving…" disabled={i === 0} aria-label={`Move ${t.name}’s testimonial up`}>
                    ↑ Move up
                  </Submit>
                  <Submit className="btn btn-quiet" name="intent" value="down" busy="Moving…" disabled={i === all.length - 1} aria-label={`Move ${t.name}’s testimonial down`}>
                    ↓ Move down
                  </Submit>
                </form>
              </div>
              <details className="tm-delete">
                <summary>Delete</summary>
                <form action={deleteTestimonial}>
                  <input type="hidden" name="id" value={t.id} />
                  <Submit className="btn btn-danger" busy="Deleting…">
                    Yes, delete it
                  </Submit>
                </form>
              </details>
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
