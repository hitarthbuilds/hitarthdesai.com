import type { CSSProperties } from "react";
import type { Case, Point } from "@/site/lib/cases";
import { cases } from "@/site/lib/cases";
import { estimate } from "@/site/lib/pricing";
import { Money, ScrubText } from "../client-bits";
import { CaseDoor, Foot } from "../Door";
import { Arrow, Ext, Split } from "../ui";
import { PriceIt, Rail } from "./bits";

const pad = (n: number) => String(n).padStart(2, "0");

/* A screen in a browser frame, or a phone. */
function Shot({ p, host, name }: { p: Point; host: string; name: string }) {
  if (!p.img) return null;
  return p.phone ? (
    <div className="phone">
      <img src={p.img} alt={`${name} on a phone.`} width={520} height={1125} loading="lazy" decoding="async" />
    </div>
  ) : (
    <div className="frame">
      <div className="frame__bar mono">
        <span className="frame__dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <span className="frame__host">{host}</span>
      </div>
      <img src={p.img} alt={`${name}: ${p.cap}.`} width={1440} height={900} loading="lazy" decoding="async" />
    </div>
  );
}

/*
  The case page. The markup is the same for all nine; the stylesheet gives each client a different page:
  a different hero, a different way of laying out what the site does, different buttons, corners and type.
*/
export default function CasePage({ c, next }: { c: Case; next: Case }) {
  const vars = { "--w-bg": c.bg, "--w-ink": c.ink, "--w-acc": c.acc, "--w-acc-ink": c.accInk, "--w-veil": c.veil } as CSSProperties;
  const tape = `${c.name} · ${c.type} · ${c.host} · `;
  const total = pad(cases.length);

  const label = (
    <p className="c-label mono" data-reveal="">
      <b>02</b> What it does
    </p>
  );
  const items = c.points.map((p, k) => (
    <article className={`c-item${p.phone ? " c-item--phone" : ""}`} key={k} style={{ "--k": k } as CSSProperties}>
      <div className="c-item__txt">
        <p className="c-item__no mono">
          <b>{pad(k + 1)}</b> / {pad(c.points.length)}
          {p.cap ? <span>{p.cap}</span> : null}
        </p>
        {p.title ? <h3 className="c-item__title ct">{p.title}</h3> : null}
        <p className={p.title ? "c-item__body" : "c-item__point ct"}>{p.text}</p>
      </div>
      {p.img ? (
        <figure className="c-item__vis">
          <Shot p={p} host={c.host} name={c.name} />
        </figure>
      ) : null}
    </article>
  ));

  return (
    <main className={`pg case w--${c.id} c--${c.id}`} id="main" style={vars}>
      <header className="c-hero">
        <div className="c-hero__tape mono" aria-hidden="true">
          <div>
            {Array.from({ length: 12 }, (_, i) => (
              <span key={i}>{tape}</span>
            ))}
          </div>
        </div>
        <span className="c-hero__initial wf" aria-hidden="true">
          {c.initial}
        </span>
        <i className="c-hero__d1" aria-hidden="true" />
        <i className="c-hero__d2" aria-hidden="true" />

        <p className="c-hero__meta mono">
          <b>
            {pad(c.no)} / {total}
          </b>
          <span>{c.field}</span>
          <span>{c.type}</span>
          {c.concept ? <span className="tag">Concept</span> : null}
        </p>
        <h1 className="c-hero__title wf" aria-label={c.name}>
          {c.short.split(" ").map((word, i) => (
            <span className="l" key={i} aria-hidden="true">
              <span style={{ "--i": i } as CSSProperties}>{word}</span>
            </span>
          ))}
        </h1>
        <figure className="c-hero__shot">
          <div className="frame">
            <div className="frame__bar mono">
              <span className="frame__dots" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              <span className="frame__host">{c.host}</span>
            </div>
            <img src={c.cover} alt={c.alt} width={1440} height={900} />
          </div>
        </figure>
        {c.phone ? (
          <figure className="c-hero__phone phone" aria-hidden="true">
            <img src={c.phone} alt="" width={520} height={1125} />
          </figure>
        ) : null}
        <p className="c-hero__cta">
          <Ext className="btn btn--solid" href={c.url} magnetic cursor="Opens the live site">
            {c.links[0].label} <Arrow />
          </Ext>
          <a className="btn" href="#brief">
            Read the case <Arrow dir="down" />
          </a>
        </p>
      </header>

      <section className="c-brief" id="brief">
        <p className="c-label mono" data-reveal="">
          <b>01</b> What it is
        </p>
        <Split as="h2" className="c-brief__line ct" text={c.line} />
        <dl className="c-facts" data-reveal="">
          <div>
            <dt className="mono">Kind</dt>
            <dd>{c.concept ? `${c.type}. A design concept, not her official site yet.` : c.type}</dd>
          </div>
          <div>
            <dt className="mono">Field</dt>
            <dd>{c.field}</dd>
          </div>
          <div>
            <dt className="mono">Built with</dt>
            <dd className="chips mono">
              {c.stack.map((s) => (
                <span key={s}>{s}</span>
              ))}
            </dd>
          </div>
          <div>
            <dt className="mono">A build like this, today</dt>
            <dd className="c-price ct">
              <Money usd={estimate(c.preset)} roll />
              <small className="mono">Indicative. Not what the client paid.</small>
            </dd>
          </div>
        </dl>
      </section>

      {c.layout === "rail" ? (
        <section className="c-points c-points--rail" aria-label="What it does">
          <Rail>
            <div className="c-item c-item--lead">
              {label}
              <p className="c-lead ct">Four things this site does.</p>
              <p className="c-lead__hint mono">Keep scrolling →</p>
            </div>
            {items}
          </Rail>
        </section>
      ) : (
        <section className={`c-points c-points--${c.layout}`} aria-label="What it does">
          {label}
          {c.layout === "notes" ? (
            <div className="c-notes">
              <figure className="c-notes__vis" data-reveal="">
                <div className="frame">
                  <img src={c.cover} alt="" width={1440} height={900} loading="lazy" decoding="async" />
                </div>
              </figure>
              <div className="c-notes__list">{items}</div>
            </div>
          ) : (
            <div className={`c-${c.layout}`}>{items}</div>
          )}
        </section>
      )}

      {c.quote ? (
        <section className="c-say" aria-label={`What ${c.quote.name} said`}>
          <p className="c-label mono" data-reveal="">
            <b>03</b> In their words
          </p>
          <figure className="say">
            <span className="say__mark wf" aria-hidden="true">
              “
            </span>
            <ScrubText as="blockquote" className="say__text ct" text={c.quote.text} />
            <figcaption className="say__by" data-reveal="">
              <b>{c.quote.name}</b>
              <span className="mono">{c.quote.role}</span>
            </figcaption>
          </figure>
        </section>
      ) : null}

      <section className="c-out">
        <p className="c-out__line ct" data-reveal="">
          Want one like {c.short}?
        </p>
        <p className="c-out__cta" data-reveal="">
          {c.links.map((l) =>
            l.href.startsWith("/") ? (
              <a className="btn" href={l.href} key={l.href}>
                {l.label} <Arrow dir="right" />
              </a>
            ) : (
              <Ext className="btn" href={l.href} key={l.href} magnetic>
                {l.label} <Arrow />
              </Ext>
            ),
          )}
          <PriceIt preset={c.preset} like={c.name} className="btn" />
          <a className="btn btn--solid" href={`/contact?from=/work/${c.id}`} data-cursor="Start a project">
            Start one like it <Arrow dir="right" />
          </a>
        </p>
      </section>

      <CaseDoor c={next} />
      <Foot />
    </main>
  );
}
