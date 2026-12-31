"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { warm } from "@/lib/warm";
import type { Voice } from "@/lib/testimonials";
import { scrollToTarget } from "@/components/Motion";
import { clamp, onFrame, pinProgress, scrubbing, smooth } from "@/lib/ticker";

const pad = (n: number) => String(n).padStart(2, "0");

/** Short quotes are set large and long ones smaller, so clients who wrote different amounts share one stage. */
const size = (q: string) => (q.length <= 120 ? "s" : q.length <= 260 ? "m" : q.length <= 420 ? "l" : "xl");
/** Past this length a quote cannot be promised room on one screen, so the stage is not held in place. */
const TOO_LONG = 700;
/** How far into the first client's turn the stage already is when it comes to rest: it starts on the way up. */
const LEAD = 0.34;
/** The stage is only held on screens with room for it. The same test is written in shell.css. */
const ROOM = "(min-width:900px) and (min-height:560px) and (prefers-reduced-motion:no-preference)";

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
 * Client testimonials, one at a time. On desktops the stage is held and the scroll reads them out:
 * each client's words are set large and take their ink a word at a time as you scroll, their site is
 * drawn into the window beside them, the count turns, and a bar per client fills along the bottom;
 * then the next client takes the stage. Picking a client jumps to them. On phones, with reduced
 * motion or when a quote is too long to hold, it is a list of clients with the chosen one's words
 * beside it, moving on by itself every few seconds until someone picks. Without scripts every quote
 * is listed in full. Whatever is published in the admin panel takes all of this on by itself.
 */
export function Voices({ items }: { items: Voice[] }) {
  const root = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [auto, setAuto] = useState(false);
  const picked = useRef(false);
  const n = items.length;
  const flow = items.some((v) => v.quote.length > TOO_LONG);
  const bare = !items.some((v) => v.shot);

  useEffect(() => {
    const el = root.current;
    if (el) return warm(el);
  }, []);

  // Moves on by itself only while it can be seen, the scroll is not driving it, and never under
  // reduced motion (the bar has no animation there).
  useEffect(() => {
    const el = root.current;
    if (!el || n < 2) return;
    const seen = new IntersectionObserver(([e]) => setAuto(e.isIntersecting && !picked.current && !el.hasAttribute("data-live")), { threshold: 0.35 });
    seen.observe(el);
    return () => seen.disconnect();
  }, [n]);

  // The held stage.
  useEffect(() => {
    const el = root.current;
    if (!el || n < 2 || flow) return;
    const room = matchMedia(ROOM);
    const quotes = [...el.querySelectorAll<HTMLElement>(".vo-quote")];
    const words = quotes.map((q) => [...q.querySelectorAll<HTMLElement>(".vo-w")]);
    const shots = [...el.querySelectorAll<HTMLElement>(".vo-shotbox")];
    const tabs = [...el.querySelectorAll<HTMLElement>(".vo-tab")];
    const box = el.querySelector<HTMLElement>(".vo-quotes")!;
    const lit = quotes.map(() => 0);
    const seen = new Map<string, string>();
    // Each client's words are set as large as the stage has room for, whatever their length.
    const fit = () => {
      if (!el.hasAttribute("data-live")) return;
      const height = box.clientHeight;
      const most = Math.min(innerWidth * 0.05, innerHeight * 0.094);
      for (const q of quotes) {
        const said = q.querySelector<HTMLElement>("blockquote")!;
        const foot = q.querySelector<HTMLElement>("figcaption")!;
        const room = (height - foot.offsetHeight - (parseFloat(getComputedStyle(q).rowGap) || 0)) * 0.95;
        let lo = 13;
        let hi = most;
        for (let k = 0; k < 7; k++) {
          const mid = (lo + hi) / 2;
          said.style.fontSize = `${mid}px`;
          if (said.offsetHeight <= room) lo = mid;
          else hi = mid;
        }
        said.style.fontSize = `${lo.toFixed(1)}px`;
      }
    };
    const sized = new ResizeObserver(fit);
    sized.observe(box);
    document.fonts?.ready.then(fit).catch(() => undefined);
    const put = (node: HTMLElement, key: string, name: string, value: number) => {
      const v = value.toFixed(3);
      if (seen.get(key) === v) return;
      seen.set(key, v);
      node.style.setProperty(name, v);
    };
    const ink = (i: number, count: number) => {
      const from = lit[i];
      if (count === from) return;
      for (let k = Math.min(count, from); k < Math.max(count, from); k++) words[i][k].classList.toggle("is-lit", k < count);
      lit[i] = count;
    };
    let live = false;
    let shown = -1;
    const rest = () => {
      live = false;
      shown = -1;
      seen.clear();
      el.removeAttribute("data-live");
      quotes.forEach((q, i) => {
        ink(i, 0);
        q.removeAttribute("data-on");
        q.style.removeProperty("--o");
        q.style.removeProperty("--d");
        q.querySelector<HTMLElement>("blockquote")?.style.removeProperty("font-size");
      });
      for (const s of shots) {
        s.removeAttribute("data-off");
        s.style.removeProperty("--v");
        s.style.removeProperty("--x");
      }
      for (const t of tabs) t.style.removeProperty("--s");
    };
    const off = onFrame(() => {
      const now = room.matches && scrubbing();
      if (now !== live) {
        if (!now) return rest();
        live = true;
        el.setAttribute("data-live", "");
        setAuto(false);
        fit();
      }
      if (!live) return;
      const r = el.getBoundingClientRect();
      if (r.bottom < -100 || r.top > innerHeight + 100) return;
      const lead = clamp(1 - r.top / (innerHeight * 0.7));
      const f = Math.min(n - 0.0001, lead * LEAD + pinProgress(el) * (n - LEAD));
      const a = Math.floor(f);
      const s = f - a;
      const last = a === n - 1;
      // The one on stage leaves, then the next arrives: their words are never on screen together.
      const out = last ? 0 : smooth(clamp((s - 0.8) / 0.09));
      const come = last ? 0 : smooth(clamp((s - 0.9) / 0.1));
      const t = last ? 0 : smooth(clamp((s - 0.76) / 0.24));
      put(el, "f", "--f", a + t);
      for (let i = 0; i < n; i++) {
        const o = i === a ? 1 - out : i === a + 1 ? come : 0;
        put(quotes[i], `o${i}`, "--o", o);
        put(quotes[i], `d${i}`, "--d", i === a ? -1 : 1);
        if (quotes[i].hasAttribute("data-on") !== o > 0) quotes[i].toggleAttribute("data-on", o > 0);
        ink(i, i < a ? words[i].length : i === a ? Math.round(clamp(s / 0.64) * words[i].length) : 0);
        const hidden = i < a || i > a + 1 || (i === a + 1 && t === 0);
        put(shots[i], `v${i}`, "--v", i <= a ? 1 : i === a + 1 ? t : 0);
        put(shots[i], `x${i}`, "--x", i < a ? 1 : i === a ? t : 0);
        if (shots[i].hasAttribute("data-off") !== hidden) shots[i].toggleAttribute("data-off", hidden);
        put(tabs[i], `s${i}`, "--s", i < a ? 1 : i === a ? (last ? clamp(s / 0.64) : s) : 0);
      }
      const current = !last && s > 0.9 ? a + 1 : a;
      if (current !== shown) {
        shown = current;
        setActive(current);
      }
    });
    return () => {
      off();
      sized.disconnect();
      rest();
    };
  }, [n, flow]);

  const pick = (i: number) => {
    const el = root.current;
    if (el?.hasAttribute("data-live")) {
      const top = el.getBoundingClientRect().top + scrollY;
      scrollToTarget(top + (el.offsetHeight - innerHeight) * clamp((i + 0.3 - LEAD) / (n - LEAD)) + 2);
      return;
    }
    picked.current = true;
    setAuto(false);
    setActive(i);
  };
  const onKey = (e: React.KeyboardEvent) => {
    const step = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (active + step + n) % n;
    pick(next);
    root.current?.querySelectorAll<HTMLElement>(".vo-tab")[next]?.focus();
  };
  const current = items[active] ?? items[0];

  return (
    <div className="vo" ref={root} data-run={auto ? "" : undefined} data-one={n < 2 ? "" : undefined} data-flow={flow ? "" : undefined} data-bare={bare ? "" : undefined} style={{ "--n": n, "--turns": Math.min(n, 6) } as React.CSSProperties}>
      <div className="vo-stage">
        <p className="vo-head" aria-hidden="true">
          <span className="vo-mark serif">“</span>
          <span className="vo-num">
            <span className="odo dx vo-odo">
              <span className="odo-strip">
                {items.map((v, i) => (
                  <i key={v.id}>{pad(i + 1)}</i>
                ))}
              </span>
            </span>
            <span className="mono">/ {pad(n)}</span>
          </span>
        </p>
        <div className="vo-list" role="tablist" aria-label="Clients" aria-orientation="vertical" onKeyDown={onKey}>
          {items.map((v, i) => (
            <button key={v.id} type="button" role="tab" id={`vo-tab-${v.id}`} className="vo-tab" aria-selected={i === active} aria-controls={`vo-panel-${v.id}`} tabIndex={i === active ? 0 : -1} onClick={() => pick(i)} data-track="ui_click" data-track-control={`voice_${v.slug ?? v.id}`}>
              <span className="mono vo-tab-n">{pad(i + 1)}</span>
              <span className="dx vo-tab-name">{v.label}</span>
              <span className="mono vo-tab-host">{v.empty ? "not published" : v.label === v.name ? v.role : v.name}</span>
              <i className="vo-bar" aria-hidden="true" onAnimationEnd={() => setActive((k) => (k + 1) % n)} />
            </button>
          ))}
        </div>
        <div className="vo-quotes">
          {items.map((v, i) => (
            <figure key={v.id} role="tabpanel" id={`vo-panel-${v.id}`} aria-labelledby={`vo-tab-${v.id}`} className="vo-quote" data-active={i === active ? "" : undefined} data-empty={v.empty ? "" : undefined} data-len={v.empty ? "s" : size(v.quote)}>
              <blockquote className="serif">{v.empty ? <p>{`${v.client}’s words go here.`}</p> : <Said text={v.quote} />}</blockquote>
              <figcaption data-plain={v.shot ? undefined : ""}>
                {v.shot && <img className="vo-shot" src={v.shot} alt="" width={720} height={540} loading="lazy" decoding="async" />}
                <p className="vo-who">
                  <b className="dx">{v.empty ? "Their name" : v.name}</b>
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
        <div className="vo-shots" aria-hidden="true">
          <div className="vo-win">
            <p className="mono vo-winbar">
              <span className="vo-live">
                <i />
                {current.host ? "Live" : "Client"}
              </span>
              <span className="vo-winhost">{current.host ?? current.client}</span>
            </p>
            <div className="vo-frame">
              {items.map((v) => (
                <span key={v.id} className="cut vo-shotbox" data-plain={v.slug && v.shot ? undefined : ""}>
                  {v.slug && v.shot ? <img src={`/work/live/${v.slug}.webp`} alt="" width={2000} height={1250} loading="lazy" decoding="async" /> : <b className="dx">{v.label}</b>}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
