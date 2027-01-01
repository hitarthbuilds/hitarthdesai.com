import type { CSSProperties, ReactNode } from "react";
import { PriceIt } from "@/site/components/case/bits";
import { Door, Foot } from "@/site/components/Door";
import Faq from "@/site/components/Faq";
import { Ext, Whole } from "@/site/components/ui";
import type { Case } from "@/site/lib/cases";
import { costBySlug } from "@/site/lib/cost";
import { hireFrom, hires, STEPS, type Hire, type PriceRow } from "@/site/lib/hire";
import { estimate, money } from "@/site/lib/pricing";
import { person, systems } from "@/site/lib/site";

const two = (n: number) => String(n).padStart(2, "0");

/* A section of the sheet, lettered the way a detail on a drawing is. */
/*
  How wide each capital of the headline face is, in ems, measured in the browser at the weight, width and tracking
  the headline is set in. With it the page can be sent with a headline already sized to fit its own words:
  no script measures anything, so nothing jumps after the first paint.
*/
const EM: Record<string, number> = {
  A: 0.919, B: 0.895, C: 0.904, D: 0.898, E: 0.825, F: 0.772, G: 0.977, H: 0.974, I: 0.36, J: 0.729, K: 0.953, L: 0.751, M: 1.143,
  N: 0.972, O: 0.973, P: 0.83, Q: 0.973, R: 0.908, S: 0.847, T: 0.842, U: 0.954, V: 0.903, W: 1.195, X: 0.926, Y: 0.931, Z: 0.842,
  ".": 0.346, ",": 0.346, "-": 0.381, " ": 0.255, "&": 1.03,
};
const ems = (text: string) => [...text.toUpperCase()].reduce((sum, ch) => sum + (EM[ch] ?? 0.8), 0);

/* The headline on one sheet: an outlined line and an inked one, each kept whole on a wide screen when that leaves them large enough. */
export function SheetTitle({ thin, solid }: { thin: string; solid: string }) {
  const line = Math.max(ems(thin), ems(solid)) * 1.03;
  const word = Math.max(...`${thin} ${solid}`.split(" ").map(ems)) * 1.03;
  // Below about a fifteenth of the sheet's width a single line reads as small print, so those words stack instead.
  const stack = line > 15;
  return (
    <h1 className="hi-title" data-stack={stack ? "" : undefined} style={{ "--w": line.toFixed(2), "--ww": word.toFixed(2) } as CSSProperties}>
      <span className="hi-title__thin">
        <Whole text={thin} />
      </span>{" "}
      <span className="hi-title__solid">
        <Whole text={solid} />
      </span>
    </h1>
  );
}

export function Detail({ letter, kind, title, id, children }: { letter: string; kind: string; title: string; id: string; children: ReactNode }) {
  return (
    <section className="hi-sec" id={id} aria-labelledby={`${id}-t`}>
      <header className="hi-head">
        <span className="hi-tag" aria-hidden="true">
          {letter}
        </span>
        <p className="mono" data-reveal="">
          {kind}
        </p>
        <h2 id={`${id}-t`} data-reveal="">
          {title}
        </h2>
      </header>
      {children}
    </section>
  );
}

/* A schedule of prices. The time sits under the name, so the table is two columns at any width. */
export function Prices({ rows }: { rows: PriceRow[] }) {
  return (
    <table className="hi-table">
      <thead>
        <tr className="mono">
          <th scope="col">What you get</th>
          <th scope="col">Price</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.what} data-reveal="">
            <th scope="row">
              {r.what}
              <small className="mono">{r.time}</small>
            </th>
            <td>
              <b>{r.price}</b>
              <small className={`mono hi-flag${r.fixed ? " hi-flag--fixed" : ""}`}>{r.fixed ? "Fixed" : "Indicative, from"}</small>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* One role, on a sheet of its own: the answer first, then scope, evidence, the way it starts, prices and fit. */
export default function HireSheet({ h, cases, notes }: { h: Hire; cases: Case[]; notes: { slug: string; title: string }[] }) {
  const no = hires.indexOf(h) + 1;
  const from = hireFrom(h);
  const voice = cases.find((c) => c.quote);
  const guide = costBySlug(h.guide);
  const others = hires.filter((x) => x.slug !== h.slug);

  return (
    <main className="pg pg--hire" id="main">
      <header className="hi-hero">
        <p className="hi-strip mono">
          <span>
            <a href="/hire">Hire</a> · Sheet {two(no)} of {two(hires.length)}
          </span>
          <span>Scale 1 : 1</span>
          <span>Drawn by H. Desai · {person.city}</span>
        </p>
        <SheetTitle thin={h.h1.thin} solid={h.h1.solid} />
        <p className="hi-span mono">
          <i aria-hidden="true" />
          <span>{h.span}</span>
          <i aria-hidden="true" />
        </p>
        <div className="hi-hero__row">
          <div className="hi-lede">
            {h.lede.map((p) => (
              <p key={p}>{p}</p>
            ))}
            <p className="hi-actions">
              <a className="btn btn--solid btn--xl" href={`/contact?from=${from}`} data-cursor="Opens the form">
                Start a project <span className="arr">→</span>
              </a>
              <a className="btn btn--xl" href="#costs">
                What it costs <span className="arr">↓</span>
              </a>
            </p>
          </div>
          <dl className="hi-block" aria-label="At a glance">
            {h.facts.map(([k, v]) => (
              <div key={k}>
                <dt className="mono">{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </header>

      <Detail letter="A" kind="Detail A · Scope" title="What you can hire me for." id="scope">
        <ol className="hi-scopes">
          {h.scopes.map((s, i) => (
            <li key={s.name} data-reveal="">
              <span className="mono">A{i + 1}</span>
              <h3>{s.name}</h3>
              <p>{s.text}</p>
            </li>
          ))}
        </ol>
      </Detail>

      <Detail letter="B" kind="Detail B · Evidence" title={h.proof.title} id="proof">
        <p className="hi-sec__text" data-reveal="">
          {h.proof.text}
        </p>
        <div className={`hi-proof hi-proof--${cases.length}`}>
          {cases.map((c) => (
            <a className="hi-case" key={c.id} href={c.href} data-cursor={`Enter ${c.short}`} data-reveal="">
              <span className="hi-case__pic">
                <img src={c.cover} alt={c.alt} width={1440} height={900} loading="lazy" decoding="async" />
              </span>
              <span className="mono hi-case__kind">
                {c.type}
                {c.concept && !/concept/i.test(c.type) ? " · concept" : ""} · {c.field}
              </span>
              <b>{c.name}</b>
              <span className="hi-case__line">{c.line}</span>
              <span className="hi-case__stack mono">{c.stack.join(" · ")}</span>
              <span className="hi-case__go mono">
                <span>A build like this, today: {money(estimate(c.preset))}, indicative</span>
                <span>Open the case →</span>
              </span>
            </a>
          ))}
          {voice?.quote ? (
            <figure className="hi-voice" data-reveal="">
              <blockquote>“{voice.quote.text}”</blockquote>
              <figcaption className="mono">
                <b>{voice.quote.name}</b> · {voice.quote.role}
              </figcaption>
            </figure>
          ) : null}
        </div>
        {h.proof.tools ? (
          <ul className="hi-parts" aria-label="Open-source tools">
            {systems.map((s, i) => (
              <li key={s.id} data-reveal="">
                <Ext href={s.href} cursor={`Open on ${s.cta}`}>
                  <span className="mono">P{i + 1}</span>
                  <b>{s.name}</b>
                  <span>
                    {s.field}. {s.line}
                  </span>
                  <span className="mono">{s.cta} ↗</span>
                </Ext>
              </li>
            ))}
          </ul>
        ) : null}
      </Detail>

      <Detail letter="C" kind="Detail C · Sequence" title="How it starts." id="how">
        <ol className="hi-steps">
          {STEPS.map((s, i) => (
            <li key={s.name} data-reveal="">
              <span className="mono">Step {two(i + 1)}</span>
              <h3>{s.name}</h3>
              <p>{s.text}</p>
            </li>
          ))}
        </ol>
      </Detail>

      <Detail letter="D" kind="Detail D · Schedule of prices" title="What it costs." id="costs">
        <Prices rows={h.prices} />
        <p className="hi-note" data-reveal="">
          Only the landing page and the care plan are fixed prices. Every other figure is where a quote starts: you get a written scope and a fixed price before any work starts. Taxes are not
          included.
        </p>
        <p className="hi-actions" data-reveal="">
          <PriceIt preset={h.preset} like={null} className="btn btn--solid">
            Build your own quote
          </PriceIt>
          {guide ? (
            <a className="btn" href={`/cost/${guide.slug}`}>
              {guide.h1} <span className="arr">→</span>
            </a>
          ) : null}
        </p>
      </Detail>

      <Detail letter="E" kind="Detail E · Tolerances" title="Where this fits, and where it does not." id="fit">
        <div className="hi-fit">
          <div data-reveal="">
            <h3 className="mono">A good fit</h3>
            <ul>
              {h.fit.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </div>
          <div data-reveal="">
            <h3 className="mono">Not a fit</h3>
            <ul>
              {h.unfit.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </div>
        </div>
      </Detail>

      <Detail letter="F" kind="Detail F · References" title="Read before you write." id="read">
        <div className="hi-refs">
          {notes.length ? (
            <div data-reveal="">
              <h3 className="mono">Field notes on this work</h3>
              <ol>
                {notes.map((n) => (
                  <li key={n.slug}>
                    <a href={`/blog/${n.slug}`}>{n.title}</a>
                  </li>
                ))}
              </ol>
            </div>
          ) : null}
          <div data-reveal="">
            <h3 className="mono">The other sheets</h3>
            <ul>
              {others.map((x) => (
                <li key={x.slug}>
                  <a href={`/hire/${x.slug}`}>{x.label}</a>
                </li>
              ))}
              <li>
                <a href="/work">All nine client builds</a>
              </li>
              <li>
                <a href="/pricing">Pricing and the quote builder</a>
              </li>
            </ul>
          </div>
        </div>
      </Detail>

      <Faq title="Asked before hiring." list={h.qa} />

      <a className="hi-cta" href={`/contact?from=${from}`} data-cursor="Opens the form">
        <span className="mono">Next step · Step 01, the brief</span>
        <b>
          Send a few lines <i aria-hidden="true">→</i>
        </b>
        <span>You get a written scope and a fixed price before any work starts.</span>
      </a>

      <Door to="/contact" />
      <Foot />
    </main>
  );
}
