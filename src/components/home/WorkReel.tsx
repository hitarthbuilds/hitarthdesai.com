"use client";

import { useEffect, useRef, useState } from "react";
import { LIVE } from "@/content/live";
import { scrollToTarget } from "@/components/Motion";
import { clamp, onFrame, pinProgress, scrubbing, smooth } from "@/lib/ticker";

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Selected work as a setlist. On desktops the stage is pinned: all six names stand in a column on
 * the left, the one being shown lit, and its capture fills the frame on the right with its details
 * in a row underneath. Scrolling steps through them (one capture gives way to the next);
 * picking a name jumps to it. On phones, with reduced motion or without scripting, it is a plain
 * list of the six projects, each with its picture.
 */
export function WorkReel() {
  const pin = useRef<HTMLDivElement>(null);
    const [active, setActive] = useState(0);
  const n = LIVE.length;

  useEffect(() => {
    const el = pin.current!;
    let shown = 0;
    const off = onFrame(() => {
      const r = el.getBoundingClientRect();
      if (r.bottom < -100 || r.top > innerHeight + 100) return;
      if (!scrubbing()) return;
      const p = pinProgress(el);
      el.style.setProperty("--p", p.toFixed(4));
      const f = p * (n - 1);
      const a = Math.min(n - 1, Math.floor(f));
      const t = smooth(clamp((f - a - 0.62) / 0.38));
      const b = Math.min(n - 1, a + 1);
      const now = t > 0.5 ? b : a;
      if (now !== shown) {
        shown = now;
        setActive(now);
      }
    });
    return off;
  }, [n]);

  const goTo = (i: number) => {
    const el = pin.current;
    if (!el || !scrubbing()) return;
    const top = el.getBoundingClientRect().top + scrollY;
    scrollToTarget(top + ((el.offsetHeight - innerHeight) * i) / (n - 1) + 2);
  };
  const current = LIVE[active];

  return (
    <section className="reel" id="work" data-tone="night" aria-labelledby="reel-title">
      <header className="sec-head reel-head">
        <p className="mono kick">
          <b>(04) Selected work</b>
          <span>{pad(n)} sites, all live</span>
        </p>
        <h2 className="sec-title dx" id="reel-title" data-reveal="up">
          Selected <span className="mk">work</span>
        </h2>
        <a className="btn" href="/work" data-reveal="up">
          <span className="roll">
            <span>All case studies</span>
            <span aria-hidden="true">All case studies</span>
          </span>
          <i aria-hidden="true">→</i>
        </a>
      </header>
      <div className="reel-pin" ref={pin} style={{ "--n": n } as React.CSSProperties}>
        <div className="reel-stage">
          <div className="reel-side">
            <ol className="reel-list">
              {LIVE.map((l, i) => (
                <li key={l.slug}>
                  <button type="button" className="reel-pick" aria-current={i === active ? "step" : undefined} aria-label={`Show ${l.project.name}`} onClick={() => goTo(i)} data-track="ui_click" data-track-control="reel_step">
                    <span className="mono reel-pick-n">{pad(i + 1)}</span>
                    <span className="dx reel-pick-name">{l.short}</span>
                    <i className="reel-pick-dot" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ol>
            <p className="mono reel-meter" aria-hidden="true">
              <b>{pad(active + 1)}</b>
              <i />
              <span>{pad(n)}</span>
            </p>
          </div>
          <div className="reel-view">
            <p className="mono reel-bar" aria-hidden="true">
              <span className="reel-live">
                <i />
                Live
              </span>
              <span className="reel-host">{current.host}</span>
              <span>
                {pad(active + 1)} / {pad(n)}
              </span>
            </p>
            <a className="reel-frame" href={`/projects/${current.slug}`} data-cursor="Open" data-pt-label={current.project.name} tabIndex={-1} aria-hidden="true">
              {LIVE.map((l, i) => (
                <img key={l.slug} className={i === active ? "is-on" : undefined} src={`/work/live/${l.slug}.webp`} alt="" width={2000} height={1250} loading="lazy" decoding="async" />
              ))}
            </a>
          </div>
          <div className="reel-texts">
            {LIVE.map((l, i) => (
              <article key={l.slug} className={`reel-item${i === active ? " is-on" : ""}`}>
                <p className="mono reel-count">
                  <b>{pad(i + 1)}</b> / {pad(n)} <span>{l.project.category}</span>
                </p>
                <h3 className="reel-name dx">{l.project.name}</h3>
                <img className="reel-m" src={`/work/live/${l.slug}.webp`} alt={l.project.alt} width={2000} height={1250} loading="lazy" decoding="async" />
                <div className="reel-copy">
                  <p className="mono reel-field">{l.project.field}</p>
                  <p className="reel-desc">{l.project.description}</p>
                </div>
                <div className="reel-links">
                  <a className="btn btn--hi" href={`/projects/${l.slug}`} data-pt-label={l.project.name}>
                    <span className="roll">
                      <span>Case study</span>
                      <span aria-hidden="true">Case study</span>
                    </span>
                    <i aria-hidden="true">→</i>
                  </a>
                  <a className="btn" href={l.url}>
                    <span className="roll">
                      <span>{l.host}</span>
                      <span aria-hidden="true">{l.host}</span>
                    </span>
                    <i aria-hidden="true">↗</i>
                  </a>
                </div>
              </article>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
