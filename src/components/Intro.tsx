"use client";

import { useEffect, useRef, useState } from "react";

/**
 * The opening screen: on the first visit of a session the name is set on a sheet of paper while the
 * page gets ready, a hairline draws under it, and the sheet lifts. Skipped for reduced motion and
 * repeat visits, where the hero still plays its own arrival.
 */
export function Intro() {
  const [count, setCount] = useState(0);
  const [gone, setGone] = useState(false);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    // On repeat visits the page curtain (Transit) gives the go; the hero still plays its arrival.
    if (root.classList.contains("intro-skip")) {
      setGone(true);
      return;
    }
    try {
      sessionStorage.setItem("hd-intro", "1");
    } catch {}
    window.__lenis?.stop();
    const img = document.querySelector<HTMLImageElement>(".hero-photo");
    const ready = img ? img.decode().catch(() => undefined) : Promise.resolve();
    const t0 = performance.now();
    const MIN = 1250;
    let raf = 0;
    let loaded = false;
    let skip = false;
    let out = 0;
    ready.then(() => (loaded = true));
    const step = (now: number) => {
      const t = skip ? 1 : Math.min(1, (now - t0) / MIN);
      // Ease toward 90 until the portrait is ready, then run to 100.
      const target = loaded ? 100 : 90;
      const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      setCount(Math.round(eased * target));
      if (t < 1 || !loaded) {
        raf = requestAnimationFrame(step);
        return;
      }
      setCount(100);
      out = window.setTimeout(() => {
        panel.current?.classList.add("boot-out");
        root.classList.add("intro-done");
        window.__lenis?.start();
        out = window.setTimeout(() => setGone(true), 1500);
      }, 220);
    };
    raf = requestAnimationFrame(step);
    // Never hold the page for more than about two seconds, and not at all once the visitor
    // clicks, presses a key or tries to scroll.
    const bail = setTimeout(() => {
      loaded = true;
    }, 2200);
    const hurry = () => {
      skip = true;
      loaded = true;
    };
    const signals = ["pointerdown", "keydown", "wheel", "touchstart"] as const;
    signals.forEach((s) => addEventListener(s, hurry, { once: true, passive: true }));
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(bail);
      clearTimeout(out);
      signals.forEach((s) => removeEventListener(s, hurry));
    };
  }, []);

  if (gone) return null;
  return (
    <div className="boot" ref={panel} aria-hidden="true" style={{ "--p": count / 100 } as React.CSSProperties}>
      <p className="boot-name dx">
        Hitarth Desai<i className="dot">.</i>
      </p>
      <span className="boot-rule" />
      <span className="boot-count dx">
        {String(count).padStart(3, "0")}
        <i className="dot">.</i>
      </span>
      <p className="boot-note mono">
        <span>Websites / AI systems / SaaS</span>
        <span>Est. MMXXIV</span>
      </p>
    </div>
  );
}
