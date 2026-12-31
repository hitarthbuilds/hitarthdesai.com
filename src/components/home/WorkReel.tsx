"use client";

import { useEffect, useRef, useState } from "react";
import { LIVE } from "@/content/live";
import { scrollToTarget } from "@/components/Motion";
import { clamp, onFrame, pinProgress, scrubbing, smooth } from "@/lib/ticker";
import { warm } from "@/lib/warm";

const pad = (n: number) => String(n).padStart(2, "0");
/** The share of each step that one project is simply held on screen before the next starts to come in. */
const HOLD = 0.42;

/**
 * Selected work as a reel. On desktops the stage is pinned and the scroll runs it: each site's
 * capture is drawn across the frame along a slanted edge (the cut of the H mark) while the one
 * before sinks behind it, its name rolls in letter by letter at the full height of the stage, the
 * count turns like an odometer and a row of six bars underneath fills as you go. Picking a bar
 * jumps to that site. On phones, with reduced motion or without scripting, it is a plain list of
 * the six projects, each with its picture.
 */
export function WorkReel() {
  const pin = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const n = LIVE.length;

  useEffect(() => warm(pin.current!), []);

  useEffect(() => {
    const el = pin.current!;
    const shots = [...el.querySelectorAll<HTMLElement>(".reel-shot")];
    const names = [...el.querySelectorAll<HTMLElement>(".reel-big")];
    const bars = [...el.querySelectorAll<HTMLElement>(".reel-pick")];
    const seen = new Map<string, string>();
    // Writes a custom property only when its value has changed since the last frame.
    const put = (node: HTMLElement, key: string, name: string, value: number) => {
      const v = value.toFixed(3);
      if (seen.get(key) === v) return;
      seen.set(key, v);
      node.style.setProperty(name, v);
    };
    let shown = 0;
    const off = onFrame(() => {
      const r = el.getBoundingClientRect();
      if (r.bottom < -100 || r.top > innerHeight + 100) return;
      if (!scrubbing()) return;
      const p = pinProgress(el);
      const f = p * (n - 1);
      const a = Math.min(n - 1, Math.floor(f));
      const t = a === n - 1 ? 0 : smooth(clamp((f - a - HOLD) / (1 - HOLD)));
      put(el, "p", "--p", p);
      put(el, "f", "--f", a + t);
      // The frame opens as the stage arrives, before it is held.
      put(el, "e", "--e", smooth(clamp(1 - r.top / (innerHeight * 0.9))));
      for (let i = 0; i < n; i++) {
        const v = i <= a ? 1 : i === a + 1 ? t : 0;
        const x = i < a ? 1 : i === a ? t : 0;
        const hidden = i < a || i > a + 1 || (i === a + 1 && t === 0);
        for (const [list, tag] of [
          [shots, "s"],
          [names, "n"],
        ] as const) {
          const node = list[i];
          put(node, `${tag}v${i}`, "--v", v);
          put(node, `${tag}x${i}`, "--x", x);
          if (node.hasAttribute("data-off") !== hidden) node.toggleAttribute("data-off", hidden);
        }
        put(bars[i], `b${i}`, "--s", i < a ? 1 : i === a ? clamp(f - a) : 0);
      }
      const now = t > 0.5 ? a + 1 : a;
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
          Selected <span className="mk">work<i className="dot">.</i></span>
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
            <p className="reel-num" aria-hidden="true">
              <span className="odo dx reel-odo">
                <span className="odo-strip">
                  {LIVE.map((l, i) => (
                    <i key={l.slug}>{pad(i + 1)}</i>
                  ))}
                </span>
              </span>
              <span className="mono">/ {pad(n)}</span>
            </p>
            <div className="reel-texts">
              {LIVE.map((l, i) => (
                <article key={l.slug} className={`reel-item${i === active ? " is-on" : ""}`}>
                  <a className="reel-m" href={`/projects/${l.slug}`} data-pt-label={l.project.name} data-reveal="clip" tabIndex={-1} aria-hidden="true">
                    <img src={`/work/live/${l.slug}.webp`} alt="" width={2000} height={1250} loading="lazy" decoding="async" />
                  </a>
                  <p className="mono reel-count">
                    <b>{pad(i + 1)}</b> / {pad(n)} <span>{l.project.category}</span>
                  </p>
                  <h3 className="reel-name dx">{l.project.name}</h3>
                  <p className="mono reel-field">{l.project.field}</p>
                  <p className="reel-desc">{l.project.description}</p>
                  <dl className="mono reel-spec">
                    <div>
                      <dt>Kind</dt>
                      <dd>{l.project.category}</dd>
                    </div>
                    <div>
                      <dt>Built with</dt>
                      <dd>{l.project.tools.slice(0, 3).join(" · ")}</dd>
                    </div>
                  </dl>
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
          <div className="reel-view">
            <div className="reel-win">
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
                {LIVE.map((l) => (
                  <span key={l.slug} className="cut reel-shot">
                    <img src={`/work/live/${l.slug}.webp`} alt="" width={2000} height={1250} loading="lazy" decoding="async" />
                  </span>
                ))}
              </a>
            </div>
          </div>
          <a className="reel-bigs dx" href={`/projects/${current.slug}`} data-cursor="Open" data-pt-label={current.project.name} tabIndex={-1} aria-hidden="true">
            {LIVE.map((l) => {
              const letters = [...l.short];
              return (
                <span key={l.slug} className="reel-big">
                  {letters.map((ch, k) => (
                    <span key={k} className="reel-ch" style={{ "--i": (k / letters.length).toFixed(3) } as React.CSSProperties}>
                      {ch === " " ? "\u00a0" : ch}
                    </span>
                  ))}
                  <span className="reel-ch dot" style={{ "--i": 1 } as React.CSSProperties}>
                    .
                  </span>
                </span>
              );
            })}
          </a>
          <ol className="reel-list">
            {LIVE.map((l, i) => (
              <li key={l.slug}>
                <button type="button" className="reel-pick" aria-current={i === active ? "step" : undefined} aria-label={`Show ${l.project.name}`} onClick={() => goTo(i)} data-track="ui_click" data-track-control="reel_step">
                  <span className="reel-pick-n">{pad(i + 1)}</span>
                  <span className="reel-pick-name">{l.short}</span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
