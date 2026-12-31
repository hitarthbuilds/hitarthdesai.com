"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import type { Voice } from "@/lib/testimonials";

const pad = (n: number) => String(n).padStart(2, "0");

/** Short quotes are set large and long ones smaller, so five clients of different length sit in one stage. */
const size = (q: string) => (q.length <= 120 ? "s" : q.length <= 260 ? "m" : "l");

/** A quote as paragraphs of single words, each numbered, so the words can arrive one after another. */
function Said({ text }: { text: string }) {
  let n = 0;
  return (
    <>
      {text.split(/\n{2,}/).map((para, k) => (
        <p key={k}>
          {para.split(/\s+/).filter(Boolean).map((w, j) => (
            <Fragment key={j}>
              <span className="vo-w" style={{ "--i": Math.min(n++, 70) } as React.CSSProperties}>
                {w}
              </span>{" "}
            </Fragment>
          ))}
        </p>
      ))}
    </>
  );
}

/**
 * Client testimonials, one at a time: the clients down one side, the chosen one's words large on the
 * other, with their site beside the name. It moves on by itself every few seconds while it is on
 * screen and nobody is pointing at it, and stops for good once someone picks a client. Without
 * scripts every quote is listed in full.
 */
export function Voices({ items }: { items: Voice[] }) {
  const root = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [auto, setAuto] = useState(false);
  const picked = useRef(false);

  // Only runs on its own while it can be seen, and never under reduced motion (the bar has no animation there).
  useEffect(() => {
    const el = root.current;
    if (!el || items.length < 2) return;
    const seen = new IntersectionObserver(([e]) => setAuto(e.isIntersecting && !picked.current), { threshold: 0.35 });
    seen.observe(el);
    return () => seen.disconnect();
  }, [items.length]);

  const pick = (i: number) => {
    picked.current = true;
    setAuto(false);
    setActive(i);
  };
  const onKey = (e: React.KeyboardEvent) => {
    const step = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (active + step + items.length) % items.length;
    pick(next);
    root.current?.querySelectorAll<HTMLElement>(".vo-tab")[next]?.focus();
  };

  return (
    <div className="vo" ref={root} data-run={auto ? "" : undefined} data-one={items.length < 2 ? "" : undefined}>
      <div className="vo-list" role="tablist" aria-label="Clients" aria-orientation="vertical" onKeyDown={onKey}>
        {items.map((v, i) => (
          <button key={v.id} type="button" role="tab" id={`vo-tab-${v.id}`} className="vo-tab" aria-selected={i === active} aria-controls={`vo-panel-${v.id}`} tabIndex={i === active ? 0 : -1} onClick={() => pick(i)} data-track="ui_click" data-track-control={`voice_${v.slug ?? v.id}`}>
            <span className="mono">{pad(i + 1)}</span>
            <span className="dx vo-tab-name">{v.label}</span>
            <span className="mono vo-tab-host">{v.empty ? "not published" : v.label === v.name ? v.role : v.name}</span>
            <i className="vo-bar" aria-hidden="true" onAnimationEnd={() => setActive((n) => (n + 1) % items.length)} />
          </button>
        ))}
      </div>
      <div className="vo-stage">
        {items.map((v, i) => (
          <figure key={v.id} role="tabpanel" id={`vo-panel-${v.id}`} aria-labelledby={`vo-tab-${v.id}`} className="vo-quote" data-active={i === active ? "" : undefined} data-empty={v.empty ? "" : undefined} data-len={v.empty ? "s" : size(v.quote)}>
            <blockquote className="serif">{v.empty ? <p>{`${v.client}’s words go here.`}</p> : <Said text={v.quote} />}</blockquote>
            <figcaption data-plain={v.shot ? undefined : ""}>
              {v.shot && <img className="vo-shot" src={v.shot} alt="" width={720} height={540} loading="lazy" decoding="async" />}
              <p className="vo-who">
                <b>{v.empty ? "Their name" : v.name}</b>
                <span>{v.empty ? `Their role, ${v.client}` : [v.role, v.client].filter(Boolean).join(", ")}</span>
              </p>
              {(v.slug || v.url) && (
                <p className="vo-links mono">
                  {v.slug && (
                    <a href={`/projects/${v.slug}`} data-pt-label="Case study">
                      Case study →
                    </a>
                  )}
                  {v.url && (
                    <a href={v.url} rel="noreferrer" target="_blank">
                      {v.host} ↗
                    </a>
                  )}
                </p>
              )}
            </figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}
