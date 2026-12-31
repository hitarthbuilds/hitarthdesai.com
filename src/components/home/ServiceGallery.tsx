"use client";

import { useEffect, useRef } from "react";
import { SERVICES } from "@/content/services";
import { clamp, onFrame, pinProgress, scrubbing } from "@/lib/ticker";
import { warm } from "@/lib/warm";

const pad = (n: number) => String(n).padStart(2, "0");
const ROOM = "(min-width:900px) and (min-height:560px) and (prefers-reduced-motion:no-preference)";

/**
 * The services as a gallery that travels sideways. On a desktop the section is held in place and the
 * scroll carries a row of tall panels across the screen, one per service: its rendered object, its
 * number, its name, its line and what it covers; the last panel is the way in. Each picture drifts a little against its frame as
 * it crosses, a brass rule fills along the bottom and the count turns over. On a phone the same
 * row is swiped by hand; with reduced motion or no scripts the panels are set out as a grid.
 */
export function ServiceGallery() {
  const pin = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLOListElement>(null);
  const n = SERVICES.length;

  useEffect(() => warm(pin.current!), []);

  useEffect(() => {
    const el = pin.current!;
    const box = view.current!;
    const row = track.current!;
    const cards = [...row.children] as HTMLElement[];
    const pics = cards.map((c) => c.querySelector<HTMLElement>(".sg-pic"));
    const room = matchMedia(ROOM);
    let live = false;
    let max = 0;
    let lefts: number[] = [];
    let widths: number[] = [];
    let shown = NaN;

    const measure = () => {
      const cs = getComputedStyle(box);
      const inner = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      max = Math.max(0, row.scrollWidth - inner);
      lefts = cards.map((c) => c.offsetLeft);
      widths = cards.map((c) => c.offsetWidth);
      shown = NaN;
    };
    const rest = () => {
      row.style.transform = "";
      el.style.removeProperty("--p");
      el.style.removeProperty("--f");
      pics.forEach((p) => p?.style.removeProperty("--k"));
      delete el.dataset.live;
    };
    const ro = new ResizeObserver(() => live && measure());
    ro.observe(box);
    ro.observe(row);

    const off = onFrame(() => {
      const now = room.matches && scrubbing();
      if (now !== live) {
        live = now;
        if (live) {
          el.dataset.live = "";
          measure();
        } else rest();
      }
      if (!live) return;
      const r = el.getBoundingClientRect();
      if (r.bottom < -innerHeight * 0.5 || r.top > innerHeight * 1.5) return;
      // The row waits a moment on its first panel and again on its last.
      const t = clamp((pinProgress(el) - 0.05) / 0.88);
      if (Math.abs(t - shown) < 0.0004) return;
      shown = t;
      const x = -t * max;
      row.style.transform = `translate3d(${x.toFixed(1)}px,0,0)`;
      el.style.setProperty("--p", t.toFixed(4));
      // The count follows whichever panel is nearest the left edge of the row.
      let lead = 0;
      for (let i = 0; i < n; i++) if (lefts[i] + x < widths[i] * 0.5) lead = i;
      el.style.setProperty("--f", String(lead));
      const half = innerWidth / 2;
      for (let i = 0; i < cards.length; i++) {
        const k = clamp((lefts[i] + widths[i] / 2 + x + box.offsetLeft - half) / innerWidth, -1, 1);
        pics[i]?.style.setProperty("--k", k.toFixed(3));
      }
    });
    return () => {
      off();
      ro.disconnect();
      rest();
    };
  }, [n]);

  return (
    <section className="sec sg" id="services" data-tone="night" aria-labelledby="sv-title">
      <div className="sg-pin" ref={pin} style={{ "--n": n } as React.CSSProperties}>
        <div className="sg-stage">
          <header className="sec-head sg-head">
            <p className="mono kick">
              <b>(02) Services</b>
              <span>Websites · Software · SaaS · AI</span>
            </p>
            <h2 className="sec-title dx" id="sv-title" data-reveal="up">
              What I{" "}
              <em className="it">
                do<i className="dot">.</i>
              </em>
            </h2>
            <div className="sg-aside">
              <p className="sg-num" aria-hidden="true">
                <span className="odo dx sg-odo">
                  <span className="odo-strip">
                    {SERVICES.map((s, i) => (
                      <i key={s.key}>{pad(i + 1)}</i>
                    ))}
                  </span>
                </span>
                <span className="mono">/ {pad(n)}</span>
              </p>
              <a className="btn" href="/services" data-pt-label="Services">
                <span className="roll">
                  <span>All services</span>
                  <span aria-hidden="true">All services</span>
                </span>
                <i aria-hidden="true">→</i>
              </a>
            </div>
          </header>
          <div className="sg-view" ref={view}>
            <ol className="sg-track" ref={track}>
              {SERVICES.map((s, i) => (
                <li key={s.key} className="sg-card">
                  <a href={`/services#${s.key}`} data-pt-label="Services" data-cursor="Open">
                    <span className="sg-pic">
                      <img src={s.image} alt={s.alt} width={1280} height={1600} loading="lazy" decoding="async" />
                    </span>
                    <span className="sg-top mono">
                      <b>{pad(i + 1)}</b>
                      <span>/ {pad(n)}</span>
                    </span>
                    <b className="sg-name dx">
                      {s.name}
                      <i className="dot">.</i>
                    </b>
                    <span className="sg-line it">{s.line}</span>
                    <span className="sg-points">
                      {s.points.map((x) => (
                        <span key={x}>{x}</span>
                      ))}
                    </span>
                  </a>
                </li>
              ))}
              <li className="sg-card sg-card--end">
                <a href="/contact?from=services" data-track="contact_click" data-track-method="form" data-pt-label="Contact">
                  <span className="sg-top mono">
                    <b>{pad(n + 1)}</b>
                    <span>Yours</span>
                  </span>
                  <b className="sg-end dx">
                    Tell me what you need<i className="dot">.</i>
                  </b>
                  <span className="sg-body">A few lines are enough to start. You get a written scope and a price before any work begins.</span>
                  <span className="sg-go mono">
                    Start a project <i aria-hidden="true">→</i>
                  </span>
                </a>
              </li>
            </ol>
          </div>
          <p className="sg-foot mono" aria-hidden="true">
            <span>Scroll</span>
            <i className="sg-bar">
              <i />
            </i>
            <span>
              {pad(n)} services
            </span>
          </p>
        </div>
      </div>
    </section>
  );
}
