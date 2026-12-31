"use client";

import { useEffect, useRef } from "react";
import { LIVE } from "@/content/live";
import { onFrame, pinProgress, scrubbing } from "@/lib/ticker";

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Every live site on one rail. On desktops the rail is pinned and the scroll drives it sideways, with
 * the pictures bending along the direction of travel; on phones it is a row you swipe.
 */
export function WorkRail() {
  const pin = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = pin.current!;
    const row = track.current!;
    let travel = -1;
    let shown = -1;
    const off = onFrame(() => {
      if (!scrubbing()) {
        if (shown !== -1) {
          shown = travel = -1;
          row.style.transform = "";
          el.style.removeProperty("--travel");
        }
        return;
      }
      const r = el.getBoundingClientRect();
      if (r.bottom < -200 || r.top > innerHeight + 200) return;
      const t = Math.max(0, row.scrollWidth - innerWidth);
      if (t !== travel) {
        travel = t;
        el.style.setProperty("--travel", `${t}px`);
      }
      const p = pinProgress(el);
      if (Math.abs(p - shown) < 0.0004) return;
      shown = p;
      row.style.transform = `translate3d(${(-p * travel).toFixed(1)}px,0,0)`;
      el.style.setProperty("--p", p.toFixed(4));
    });
    return off;
  }, []);

  return (
    <section className="rail" aria-label="The live sites, side by side">
      <div className="rail-pin" ref={pin}>
        <div className="rail-stage">
          <div className="rail-track" ref={track}>
            {LIVE.map(({ project: p, host }, i) => (
              <a key={p.slug} className="rail-card" href={`/projects/${p.slug}`} data-pt-label={p.name} data-cursor="Open">
                <span className="mono rail-top">
                  <b>{pad(i + 1)}</b>
                  <span>{host}</span>
                </span>
                <img src={p.image} alt={p.alt} width={1600} height={1000} loading={i < 3 ? "eager" : "lazy"} decoding="async" />
                <span className="rail-name dx">{p.name}</span>
                <span className="mono rail-field">{p.field}</span>
              </a>
            ))}
          </div>
          <p className="mono rail-foot" aria-hidden="true">
            <span>Scroll</span>
            <i />
            <span>{pad(LIVE.length)} live sites</span>
          </p>
        </div>
      </div>
    </section>
  );
}
