"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import { ease, lerp, reduced, ScrollTrigger, seg } from "@/site/lib/motion";
import { person, services } from "@/site/lib/site";
import { Clock } from "../client-bits";
import { Arrow } from "../ui";

const letters = (word: string, from = 0) =>
  word.split("").map((ch, i) => (
    <i key={i} style={{ "--i": from + i } as CSSProperties}>
      {ch}
    </i>
  ));

/*
  The first screen is about the person. His name fills it, he stands in front of half of it,
  and a sun in the accent colour follows the pointer. The sun is on the wall behind him: inside it the black
  turns to the accent and the type turns black, and he stays as he is, a photograph in front of it.

  Scroll, and the sun opens until it has taken the whole screen, the two halves of the name leave in opposite
  directions, and the client work slides up over the top.
*/

// The height of the bar at the top. While this screen is behind it the bar is drawn plain, and in ink once the sun covers it (see shell.css).
const BAR = 84;
export default function Me() {
  const wrap = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = root.current;
    const outer = wrap.current;
    if (!el || !outer) return;
    const who = el.querySelector<HTMLElement>(".hme__who");
    const next = outer.nextElementSibling;
    const html = document.documentElement;
    const still = reduced();
    const s = { p: 0, x: 0.7, y: 0.4, tx: 0.7, ty: 0.4, seen: false, t0: performance.now(), up: 0, plain: false, ink: false };
    let raf = 0;

    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const r = el.getBoundingClientRect();
      if (r.bottom <= 0) return;
      s.tx = (e.clientX - r.left) / r.width;
      s.ty = (e.clientY - r.top) / r.height;
      s.seen = true;
    };
    const frame = (t: number) => {
      raf = requestAnimationFrame(frame);
      const box = el.getBoundingClientRect();
      const plain = (next ? next.getBoundingClientRect().top : box.bottom) > BAR / 2;
      if (plain !== s.plain) html.classList.toggle("nav-plain", (s.plain = plain));
      if (!plain && s.ink) html.classList.toggle("nav-ink", (s.ink = false));
      if (box.bottom <= 0) return;
      // The sun comes up once the page is on screen, after the name has landed.
      if (!s.up && html.classList.contains("is-ready")) s.up = t;
      const up = still ? 1 : s.up ? ease.outQuint(seg(t - s.up, 900, 2500)) : 0;
      // Until a pointer shows up, the sun wanders behind his head on its own.
      if (!s.seen && !still) {
        const k = (t - s.t0) / 1000;
        s.tx = 0.7 + Math.cos(k * 0.6) * 0.13;
        s.ty = 0.42 + Math.sin(k * 0.95) * 0.16;
      }
      s.x += (s.tx - s.x) * 0.1;
      s.y += (s.ty - s.y) * 0.1;
      const w = box.width;
      const h = box.height;
      const p = seg(s.p, 0, 0.5);
      const lx = s.x * w;
      const ly = s.y * h;
      const lr = lerp(Math.min(w, h) * 0.19 * up, Math.hypot(w, h) * 1.05, ease.inCubic(p));
      el.style.setProperty("--lx", `${lx.toFixed(1)}px`);
      el.style.setProperty("--ly", `${ly.toFixed(1)}px`);
      el.style.setProperty("--lr", `${lr.toFixed(1)}px`);
      el.style.setProperty("--mx", (s.x - 0.5).toFixed(4));
      el.style.setProperty("--my", (s.y - 0.5).toFixed(4));
      el.style.setProperty("--p", p.toFixed(4));
      // Once the sun reaches the bar's farthest corner the whole bar is on the accent, and is set in black.
      const cx = box.left + lx;
      const cy = box.top + ly;
      const ink = plain && lr >= Math.hypot(Math.max(cx, window.innerWidth - cx), Math.max(Math.abs(cy), Math.abs(cy - BAR)));
      if (ink !== s.ink) html.classList.toggle("nav-ink", (s.ink = ink));
      // The same circle in the portrait's own coordinates: outside it one copy of him is drawn, inside it the other.
      if (who) {
        const r = who.getBoundingClientRect();
        const k = who.offsetWidth / (r.width || 1);
        el.style.setProperty("--wx", `${((lx + box.left - r.left) * k).toFixed(1)}px`);
        el.style.setProperty("--wy", `${((ly + box.top - r.top) * k).toFixed(1)}px`);
        el.style.setProperty("--wr", `${(lr * k).toFixed(1)}px`);
      }
    };

    raf = requestAnimationFrame(frame);
    const trigger = still ? null : ScrollTrigger.create({ trigger: outer, start: "top top", end: "bottom bottom", scrub: true, onUpdate: (self) => (s.p = self.progress) });
    window.addEventListener("pointermove", move, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      trigger?.kill();
      window.removeEventListener("pointermove", move);
      html.classList.remove("nav-plain", "nav-ink");
    };
  }, []);

  return (
    <div className="hme-wrap" ref={wrap}>
      <section className="hme" ref={root} aria-label="Hitarth Desai">
        <h1 className="sr-only">Hitarth Desai: websites, software and AI systems</h1>

        <p className="hme__meta mono">
          <b>{person.title}</b>
          <span>
            {person.city} · {person.coords}
          </span>
          <span>
            <Clock /> IST
          </span>
          <span className="hme__cue">Scroll: the clients are next ↓</span>
        </p>

        <div className="hme__row hme__row--1" aria-hidden="true">
          {letters("HITARTH")}
        </div>

        <div className="hme__row hme__row--2" aria-hidden="true">
          {letters("DESAI", 7)}
        </div>

        <i className="hme__ring" aria-hidden="true" />

        <figure className="hme__who">
          <img src="/assets/me/portrait.webp" alt="Hitarth Desai, smiling, in black and white." width={900} height={900} fetchPriority="high" draggable={false} />
        </figure>

        <div className="hme__row hme__row--1 hme__row--ghost" aria-hidden="true">
          {letters("HITARTH")}
        </div>

        {/* The sun is two discs, blended one over the other (home.css says how). */}
        <i className="hme__flip" aria-hidden="true" />
        <i className="hme__sun" aria-hidden="true" />
        {/* Him again, drawn only inside the sun and above it, so the sun never touches the photograph. */}
        <figure className="hme__who hme__who--sun" aria-hidden="true">
          <img src="/assets/me/portrait.webp" alt="" width={900} height={900} draggable={false} />
        </figure>

        <figure className="hme__card hme__card--a">
          <img src="/assets/me/chalk.jpg" alt="Hitarth chalking his hands in a gym." width={1200} height={800} fetchPriority="low" draggable={false} />
          <figcaption className="mono">Powerlifting · gold, internationally</figcaption>
        </figure>
        <figure className="hme__card hme__card--b">
          <img src="/assets/me/soundcheck.jpg" alt="Hitarth laughing with an electric guitar at a soundcheck." width={1200} height={800} fetchPriority="low" draggable={false} />
          <figcaption className="mono">Guitar · metal in drop A</figcaption>
        </figure>

        <div className="hme__say">
          <p>
            I build the layer that makes AI reliable in production, and the websites, software and SaaS products that sit on top of it. <b>All of it from scratch.</b>
          </p>
          <p className="hme__cta">
            <a className="btn btn--solid" href="#clients" data-magnetic="">
              Meet the nine clients <Arrow dir="down" />
            </a>
            <a className="btn" href="/contact?from=hero" data-magnetic="">
              Start a project <Arrow dir="right" />
            </a>
          </p>
        </div>

        <div className="hme__tick" aria-hidden="true">
          <div>
            {[0, 1].map((k) => (
              <span key={k}>
                {[...services, ...services].map((x, i) => (
                  <b key={i}>
                    {x}
                    <em>✦</em>
                  </b>
                ))}
              </span>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
