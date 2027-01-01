"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import { cases } from "@/site/lib/cases";
import { clamp, ease, gsap, lerp, reduced, ScrollTrigger, seg } from "@/site/lib/motion";
import { estimate } from "@/site/lib/pricing";
import { Money } from "../client-bits";
import { Arrow } from "../ui";

const N = cases.length;
const pad = (n: number) => String(n).padStart(2, "0");
/* How much of the scroll is spent unrolling the ring before the projects start to run sideways. */
const UNROLL = 0.13;

/*
  The home page opens on a ring of nine real sites, tilted and turning. Whichever site faces you takes over
  the screen: its colour floods in, its initial stands behind it in its own typeface, its name runs across the back.

  Scroll down and the ring unrolls. The same nine cards straighten into a row, and the rest of the scroll
  carries you sideways through every project. One formula does both: the cards sit on an arc, and scrolling
  lets the curvature of that arc fall towards zero.
*/
export default function Ring() {
  const wrap = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const wash = useRef<HTMLDivElement>(null);
  const shown = useRef(cases[0].bg);
  const [active, setActive] = useState(0);
  const s = useRef({ cur: 0, target: 0, p: 0, drag: false, x0: 0, t0: 0, moved: 0, idle: 0, hover: false, front: 0, mx: 0, my: 0, tx: 0, ty: 0 });

  const turnTo = useCallback((i: number) => {
    const st = s.current;
    const at = st.target + seg(st.p, UNROLL, 1) * (N - 1);
    let d = (((i - Math.round(at)) % N) + N) % N;
    if (d > N / 2) d -= N;
    st.target = Math.round(st.target) + d;
    st.idle = 0;
  }, []);
  const nudge = useCallback((d: number) => {
    const st = s.current;
    st.target = Math.round(st.target) + d;
    st.idle = 0;
  }, []);

  useEffect(() => {
    const el = root.current;
    const box = ring.current;
    const outer = wrap.current;
    if (!el || !box || !outer) return;
    const st = s.current;
    const still = reduced();
    const cards = Array.from(box.querySelectorAll<HTMLElement>(".ring__card"));
    const fade = Array.from(el.querySelectorAll<HTMLElement>("[data-fade]"));
    let raf = 0;
    let last = performance.now();
    let gap = 700;
    let k0 = 0.001;

    const size = () => {
      gap = (cards[0]?.offsetWidth ?? 600) * 1.14;
      k0 = (2 * Math.PI) / (N * gap);
    };

    const frame = (t: number) => {
      const dt = Math.min(64, t - last);
      last = t;
      const p = st.p;
      // It turns on its own only while it is the thing on screen, and only until you start scrolling through it.
      const top = outer.getBoundingClientRect().top;
      if (!still && !st.drag && !st.hover && !document.hidden && p < 0.004 && top > -4 && top < window.innerHeight * 0.3) {
        st.idle += dt;
        if (st.idle > 4200) {
          st.target = Math.round(st.target) + 1;
          st.idle = 0;
        }
      }
      const mix = still ? 1 : 1 - Math.pow(0.0015, dt / 1000);
      st.cur += (st.target - st.cur) * mix;
      st.tx += (st.mx - st.tx) * mix;
      st.ty += (st.my - st.ty) * mix;

      // The arc. Curvature 1 is the closed ring; near 0 it is a row.
      const open = ease.inOutCubic(seg(p, 0, UNROLL));
      const k = k0 * lerp(1, 0.085, open);
      // Each project gets a beat at the centre before the row moves on.
      const run = seg(p, UNROLL, 1) * (N - 1);
      const f = run - Math.floor(run);
      const u = st.cur + Math.floor(run) + lerp(f, f * f * (3 - 2 * f), 0.7);

      cards.forEach((card, i) => {
        let d = (((i - u) % N) + N) % N;
        if (d > N / 2) d -= N;
        const ang = d * gap * k;
        const near = clamp(1 - Math.abs(d));
        card.style.transform = `translate3d(${(Math.sin(ang) / k).toFixed(1)}px,0,${((Math.cos(ang) - 1) / k).toFixed(1)}px) rotateY(${ang.toFixed(4)}rad) scale(${(1 + near * 0.06).toFixed(3)})`;
        card.style.setProperty("--dim", ((1 - near) * 0.58).toFixed(3));
      });

      // The whole ring leans, and follows the pointer a little. It levels out as it unrolls.
      const lean = 1 - open;
      box.style.transform = `rotateX(${(-7 * lean + st.ty * -5).toFixed(2)}deg) rotateY(${(st.tx * 7).toFixed(2)}deg) rotateZ(${(-3.5 * lean).toFixed(2)}deg)`;
      el.style.setProperty("--open", open.toFixed(3));
      el.style.setProperty("--spin", `${(u * -40).toFixed(1)}deg`);
      fade.forEach((x) => (x.style.opacity = (1 - open).toFixed(3)));

      const idx = ((Math.round(u) % N) + N) % N;
      if (idx !== st.front) {
        st.front = idx;
        setActive(idx);
      }
      raf = requestAnimationFrame(frame);
    };

    const down = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      st.drag = true;
      st.moved = 0;
      st.x0 = e.clientX;
      st.t0 = st.target;
    };
    const move = (e: PointerEvent) => {
      st.mx = e.clientX / window.innerWidth - 0.5;
      st.my = e.clientY / window.innerHeight - 0.5;
      if (!st.drag) return;
      const dx = e.clientX - st.x0;
      st.moved = Math.max(st.moved, Math.abs(dx));
      st.target = st.t0 - dx / (gap * 0.72);
    };
    const up = () => {
      if (!st.drag) return;
      st.drag = false;
      st.target = Math.round(st.target);
      st.idle = 0;
    };
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      const r = outer.getBoundingClientRect();
      if (r.bottom < window.innerHeight * 0.5 || r.top > window.innerHeight * 0.5) return;
      if (e.key === "ArrowRight") nudge(1);
      else if (e.key === "ArrowLeft") nudge(-1);
      else if (/^[1-9]$/.test(e.key)) turnTo(Number(e.key) - 1);
    };
    const enter = () => (st.hover = true);
    const leave = () => (st.hover = false);

    size();
    raf = requestAnimationFrame(frame);
    const trigger = still
      ? null
      : ScrollTrigger.create({ trigger: outer, start: "top top", end: "bottom bottom", scrub: true, onUpdate: (self) => (st.p = self.progress) });
    const stage = box.parentElement!;
    stage.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    window.addEventListener("keydown", key);
    window.addEventListener("resize", size);
    stage.addEventListener("pointerenter", enter);
    stage.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(raf);
      trigger?.kill();
      stage.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      window.removeEventListener("keydown", key);
      window.removeEventListener("resize", size);
      stage.removeEventListener("pointerenter", enter);
      stage.removeEventListener("pointerleave", leave);
    };
  }, [nudge, turnTo]);

  /* The new colour floods in from the middle of the ring. */
  useEffect(() => {
    const el = root.current;
    const w = wash.current;
    const next = cases[active].bg;
    if (!el || !w || next === shown.current) return;
    el.style.setProperty("--h-base", shown.current);
    shown.current = next;
    if (reduced()) {
      el.style.setProperty("--h-base", next);
      return;
    }
    w.style.background = next;
    const tween = gsap.fromTo(
      w,
      { clipPath: "circle(0% at 50% 45%)" },
      { clipPath: "circle(120% at 50% 45%)", duration: 0.95, ease: "power3.out", overwrite: true, onComplete: () => el.style.setProperty("--h-base", next) },
    );
    return () => {
      tween.kill();
    };
  }, [active]);

  /* Only the card facing you is a door. A click on any other brings it round; a drag is never a click. */
  const onCard = (e: MouseEvent, i: number) => {
    if (s.current.moved > 8) {
      e.preventDefault();
      return;
    }
    if (i !== s.current.front) {
      e.preventDefault();
      turnTo(i);
    }
  };

  const c = cases[active];
  const vars = { "--h-bg": c.bg, "--h-ink": c.ink, "--h-acc": c.acc, "--h-acc-ink": c.accInk, "--h-veil": c.veil, "--h-base": cases[0].bg } as CSSProperties;

  return (
    <div className="hring-wrap" id="clients" ref={wrap}>
      <section className="hring" ref={root} style={vars} aria-roledescription="carousel" aria-label="Nine client builds">
        <h2 className="sr-only">Nine client builds</h2>
        <div className="hring__wash" ref={wash} aria-hidden="true" />

        <div className="hring__initials" aria-hidden="true">
          {cases.map((x, i) => (
            <span key={x.id} className={`w--${x.id} wf${i === active ? " is-on" : ""}`} style={{ color: x.veil }}>
              {x.initial}
            </span>
          ))}
        </div>

        <div className={`hring__band w--${c.id} wf`} key={`b-${c.id}`} aria-hidden="true">
          <div>
            {Array.from({ length: 8 }, (_, i) => (
              <span key={i}>{c.short}</span>
            ))}
          </div>
        </div>

        <p className="hring__intro" data-fade="">
          <b>The client work.</b> Nine sites, built from scratch for nine different people. None of them look related. Keep scrolling and the ring unrolls into all nine.
        </p>
        <p className="hring__spin mono" data-fade="" aria-hidden="true">
          <svg viewBox="0 0 120 120">
            <defs>
              <path id="hring-circle" d="M60,60 m-46,0 a46,46 0 1,1 92,0 a46,46 0 1,1 -92,0" />
            </defs>
            <text>
              <textPath href="#hring-circle">Scroll to unroll the ring · Scroll to unroll the ring · </textPath>
            </text>
          </svg>
          <b>↓</b>
        </p>

        <div className="hring__stage">
          <div className="ring" ref={ring}>
            {cases.map((x, i) => (
              <a
                key={x.id}
                href={x.href}
                className="ring__card"
                onClick={(e) => onCard(e, i)}
                onFocus={() => turnTo(i)}
                draggable={false}
                data-cursor={i === active ? `Enter ${x.short}` : "Bring round"}
                aria-label={`${x.name}, ${x.type.toLowerCase()}. Open the page.`}
              >
                <div className="frame">
                  <div className="frame__bar mono">
                    <span className="frame__dots" aria-hidden="true">
                      <i />
                      <i />
                      <i />
                    </span>
                    <span className="frame__host">{x.host}</span>
                  </div>
                  <img src={x.cover} alt="" width={1440} height={900} fetchPriority="low" decoding="async" draggable={false} />
                </div>
              </a>
            ))}
          </div>
        </div>

        {c.phone ? (
          <div className="hring__phone phone" key={`p-${c.id}`} aria-hidden="true">
            <img src={c.phone} alt="" width={520} height={1125} fetchPriority="low" decoding="async" />
          </div>
        ) : null}

        <div className={`hring__cap w--${c.id}`} key={c.id}>
          <p className="hring__meta mono">
            <b>
              {pad(c.no)} / {pad(N)}
            </b>
            <span>{c.field}</span>
            <span>{c.type}</span>
            {c.concept ? <span className="tag">Concept</span> : null}
          </p>
          <p className="hring__name wf">{c.short}</p>
        </div>

        <div className="hring__side" key={`s-${c.id}`}>
          <p className="hring__price mono">
            A build like this, today: <Money usd={estimate(c.preset)} /> <span>indicative</span>
          </p>
          <a className="btn btn--solid hring__enter" href={c.href}>
            Open {c.short} <Arrow dir="right" />
          </a>
        </div>

        <div className="hring__ctl mono">
          <button type="button" onClick={() => nudge(-1)} aria-label="Previous build">
            ←
          </button>
          <ol>
            {cases.map((x, i) => (
              <li key={x.id}>
                <button type="button" className={i === active ? "is-on" : ""} onClick={() => turnTo(i)} aria-label={x.name} aria-current={i === active}>
                  {pad(i + 1)}
                </button>
              </li>
            ))}
          </ol>
          <button type="button" onClick={() => nudge(1)} aria-label="Next build">
            →
          </button>
          <span className="hring__hint">Scroll, drag, or use ← →</span>
        </div>
      </section>
    </div>
  );
}
