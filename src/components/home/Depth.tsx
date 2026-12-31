"use client";

import { useEffect, useRef } from "react";

/**
 * Gives a chapter a little depth: its photograph and its headline shift a few pixels against each
 * other as a mouse moves over it (--mx, --my, each from -1 to 1), and the photograph closes in
 * slightly as the chapter scrolls away (--sy, 0 to 1). Fine pointers only for the first; neither
 * runs under reduced motion. The styles that read the three values are in top.css. Used by the
 * cover and the creed.
 */
export function Depth() {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const host = ref.current?.closest<HTMLElement>(".ch,.cv");
    if (!host || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const fine = matchMedia("(hover:hover) and (pointer:fine)").matches;
    let tx = 0,
      ty = 0,
      x = 0,
      y = 0,
      frame = 0;
    const tick = () => {
      x += (tx - x) * 0.07;
      y += (ty - y) * 0.07;
      host.style.setProperty("--mx", x.toFixed(4));
      host.style.setProperty("--my", y.toFixed(4));
      frame = Math.abs(tx - x) + Math.abs(ty - y) > 0.002 ? requestAnimationFrame(tick) : 0;
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const r = host.getBoundingClientRect();
      tx = ((e.clientX - r.left) / r.width) * 2 - 1;
      ty = ((e.clientY - r.top) / r.height) * 2 - 1;
      if (!frame) frame = requestAnimationFrame(tick);
    };
    const onLeave = () => {
      tx = ty = 0;
      if (!frame) frame = requestAnimationFrame(tick);
    };
    let queued = false;
    const onScroll = () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        const r = host.getBoundingClientRect();
        if (r.bottom < 0 || r.top > innerHeight) return;
        host.style.setProperty("--sy", Math.min(1, Math.max(0, -r.top / r.height)).toFixed(4));
      });
    };
    if (fine) {
      host.addEventListener("pointermove", onMove, { passive: true });
      host.addEventListener("pointerleave", onLeave);
    }
    addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => {
      cancelAnimationFrame(frame);
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerleave", onLeave);
      removeEventListener("scroll", onScroll);
    };
  }, []);

  return <i ref={ref} hidden />;
}
