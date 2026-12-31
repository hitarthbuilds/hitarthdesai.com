"use client";

import { useEffect } from "react";
import { usePath } from "@/lib/path";
import Lenis from "lenis";
import { onFrame, setPre } from "@/lib/ticker";

declare global {
  interface Window {
    __lenis?: Lenis;
    __hdReady?: boolean;
  }
}

/**
 * Site-wide motion: inertia scrolling (Lenis), scroll-triggered reveals for anything marked
 * data-reveal, a slight lean with scroll speed for anything marked data-skew, a glow at the edges of
 * the screen while the page is scrolled hard, and the page progress line. All of it stands down when the visitor prefers reduced motion.
 */
export function Motion() {
  const pathname = usePath();

  useEffect(() => {
    window.__hdReady = true;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const root = document.documentElement;
    // On a slow connection the boot script gives up waiting and shows the plain page. If the visitor
    // is still at the top when the app does arrive, the scroll-driven sections come back.
    if (root.classList.contains("reveal-fallback") && scrollY < innerHeight * 0.5) root.classList.remove("reveal-fallback");

    // Reveals: mark elements once they enter the viewport. A clip reveal starts fully clipped, which
    // the observer counts as invisible, so those are watched through their parent instead.
    const proxied = new Map<Element, HTMLElement[]>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const group = proxied.get(e.target);
          if (group) group.forEach((t) => t.classList.add("is-in"));
          else e.target.classList.add("is-in");
          io.unobserve(e.target);
        }
      },
      { rootMargin: "0px 0px -10% 0px", threshold: 0 },
    );
    const targets = [...document.querySelectorAll<HTMLElement>("[data-reveal]")];
    targets.forEach((t) => {
      const parent = t.dataset.reveal === "clip" ? t.parentElement : null;
      if (!parent) return io.observe(t);
      proxied.set(parent, [...(proxied.get(parent) ?? []), t]);
      io.observe(parent);
    });
    // The last lines of a page can sit inside the bottom margin even at full scroll, so once the
    // page reaches its end, anything still waiting on screen is revealed too.
    const atEnd = () => {
      if (innerHeight + scrollY < root.scrollHeight - 4) return;
      targets.forEach((t) => {
        if (!t.classList.contains("is-in") && t.getBoundingClientRect().top < innerHeight) t.classList.add("is-in");
      });
    };
    addEventListener("scroll", atEnd, { passive: true });
    requestAnimationFrame(atEnd);

    // Long lists lean a little with the speed of the scroll and straighten as it settles.
    const leaning = [...document.querySelectorAll<HTMLElement>("[data-skew]")];
    let skew = 0;
    let shown = 0;
    let lenis: Lenis | undefined;
    const lean = () => {
      if (!leaning.length || !lenis) return;
      const target = Math.max(-1.6, Math.min(1.6, lenis.velocity * -0.04));
      skew += (target - skew) * 0.12;
      if (Math.abs(skew) < 0.01 && target === 0) skew = 0;
      if (skew === shown || (Math.abs(skew - shown) < 0.004 && skew !== 0)) return;
      shown = skew;
      leaning.forEach((el) => (el.style.transform = skew ? `skewY(${skew.toFixed(3)}deg)` : ""));
    };

    // Scrolled hard, the edges of the screen heat up; they cool as the page settles.
    const rim = document.querySelector<HTMLElement>(".rim");
    let heat = 0;
    let heatShown = 0;
    const glow = () => {
      if (!rim || !lenis) return;
      const target = Math.min(1, Math.max(0, (Math.abs(lenis.velocity) - 26) / 80));
      heat += (target - heat) * (target > heat ? 0.22 : 0.05);
      if (heat < 0.004 && target === 0) heat = 0;
      if (heat === heatShown || (Math.abs(heat - heatShown) < 0.004 && heat !== 0)) return;
      heatShown = heat;
      rim.style.opacity = heat ? heat.toFixed(3) : "";
    };

    // In a list marked data-lit-list, the row passing the middle of the screen lights up as if it
    // were under the pointer; a real pointer over the list takes over.
    const lists = [...document.querySelectorAll<HTMLElement>("[data-lit-list]")].map((el) => ({ el, items: [...el.querySelectorAll<HTMLElement>("[data-lit-item]")], lit: null as HTMLElement | null }));
    const light = () => {
      for (const l of lists) {
        const r = l.el.getBoundingClientRect();
        let best: HTMLElement | null = null;
        if (!reduced.matches && r.bottom > 0 && r.top < innerHeight && !l.el.matches(":hover")) {
          const line = innerHeight * 0.52;
          let near = innerHeight * 0.3;
          for (const it of l.items) {
            const b = it.getBoundingClientRect();
            const d = Math.abs((b.top + b.bottom) / 2 - line);
            if (d < near) {
              near = d;
              best = it;
            }
          }
        }
        if (best === l.lit) continue;
        l.lit?.removeAttribute("data-lit");
        best?.setAttribute("data-lit", "");
        l.lit = best;
      }
    };

    // Page progress, written to the root so the line under the header can follow it.
    let progress = -1;
    const measure = () => {
      const max = Math.max(1, root.scrollHeight - innerHeight);
      const p = Math.min(1, Math.max(0, scrollY / max));
      if (Math.abs(p - progress) < 0.0005) return;
      progress = p;
      root.style.setProperty("--page", p.toFixed(4));
    };

    const start = () => {
      if (reduced.matches || lenis) return;
      lenis = new Lenis({ lerp: 0.1, wheelMultiplier: 1, anchors: { offset: 0 }, autoRaf: false });
      window.__lenis = lenis;
      setPre((t) => lenis?.raf(t));
    };
    const stop = () => {
      setPre(null);
      skew = shown = 0;
      heat = heatShown = 0;
      if (rim) rim.style.opacity = "";
      lists.forEach((l) => l.lit?.removeAttribute("data-lit"));
      leaning.forEach((el) => (el.style.transform = ""));
      lenis?.destroy();
      lenis = undefined;
      window.__lenis = undefined;
    };
    const off = onFrame(() => {
      lean();
      glow();
      light();
      measure();
    }, -10);
    const onPref = () => (reduced.matches ? stop() : start());
    start();
    reduced.addEventListener("change", onPref);
    return () => {
      io.disconnect();
      off();
      removeEventListener("scroll", atEnd);
      reduced.removeEventListener("change", onPref);
      stop();
    };
  }, [pathname]);
  return null;
}

/** Scrolls to an element through Lenis when it is running, otherwise natively. */
export function scrollToTarget(target: HTMLElement | number, immediate = false) {
  if (window.__lenis) window.__lenis.scrollTo(target, { immediate, duration: 1.2 });
  else if (typeof target === "number") scrollTo(0, target);
  else target.scrollIntoView({ behavior: "auto" });
}
