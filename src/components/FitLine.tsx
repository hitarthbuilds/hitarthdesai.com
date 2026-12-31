"use client";

import { useEffect, useRef } from "react";
import { clamp, onFrame, smooth } from "@/lib/ticker";

/**
 * A word or name set to the width of its container: it is measured once the font is in and sized so
 * the line just fills the row. The letters rise one by one, either when the page opens or when the
 * line scrolls into view, and under the pointer they give a little and spring back.
 * Assistive tech reads the plain text.
 */
export function FitLine({ text, className = "", when = "intro" }: { text: string; className?: string; when?: "intro" | "view" }) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = ref.current!;
    const line = el.querySelector<HTMLElement>(".fit-line")!;
    const letters = [...el.querySelectorAll<HTMLElement>(".fit-l")];
    const root = document.documentElement;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const fine = matchMedia("(hover:hover) and (pointer:fine)");

    // Measure the text in the line's own face at a known size, then size the line to fill the row.
    const fit = () => {
      const probe = document.createElement("span");
      probe.className = line.className;
      probe.style.cssText = "position:absolute;visibility:hidden;white-space:nowrap;font-size:200px;padding:0";
      probe.textContent = text;
      el.appendChild(probe);
      const w = probe.getBoundingClientRect().width / 200;
      probe.remove();
      if (w > 0) el.style.setProperty("--k", (0.95 / w).toFixed(5));
    };
    fit();
    document.fonts?.ready.then(fit);

    let seen = when === "intro";
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        seen = true;
        el.classList.add("is-in");
        io.disconnect();
      },
      { rootMargin: "0px 0px -12% 0px" },
    );
    if (when === "view") io.observe(el);

    const press = letters.map(() => 0);
    const speed = letters.map(() => 0);
    const centres = letters.map(() => ({ x: 0, y: 0 }));
    let x = -9999;
    let y = -9999;
    const onMove = (e: PointerEvent) => {
      x = e.clientX;
      y = e.clientY;
    };
    const onLeave = () => {
      x = y = -9999;
    };
    el.addEventListener("pointermove", onMove, { passive: true });
    el.addEventListener("pointerleave", onLeave);

    // Under the pointer the letters give a little and spring back.
    const off = onFrame(() => {
      if (reduced.matches || !seen || !root.classList.contains("intro-done")) return;
      const near = fine.matches && x > -9000;
      if (!near && !press.some((v, i) => Math.abs(v) > 0.001 || Math.abs(speed[i]) > 0.001)) return;
      const r = el.getBoundingClientRect();
      if (r.bottom < -80 || r.top > innerHeight + 80) return;
      if (near)
        letters.forEach((l, i) => {
          const b = l.getBoundingClientRect();
          centres[i].x = b.left + b.width / 2;
          centres[i].y = b.top + b.height / 2;
        });
      letters.forEach((l, i) => {
        const target = near ? smooth(clamp(1 - Math.hypot(x - centres[i].x, y - centres[i].y) / 260)) : 0;
        speed[i] = (speed[i] + (target - press[i]) * 0.16) * 0.78;
        press[i] += speed[i];
        if (Math.abs(press[i]) < 0.001 && Math.abs(speed[i]) < 0.001 && target === 0) press[i] = speed[i] = 0;
        const f = press[i];
        l.style.scale = f ? `${(1 + f * 0.06).toFixed(4)} ${(1 - f * 0.15).toFixed(4)}` : "";
      });
    });
    return () => {
      off();
      io.disconnect();
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
    };
  }, [text, when]);

  let n = 0;
  return (
    <span className={`fit ${when === "view" ? "fit--view " : ""}${className}`.trim()} ref={ref} style={{ "--k": (1 / (text.length * 0.56)).toFixed(4) } as React.CSSProperties}>
      <span className="sr-only">{text}</span>
      <span className="fit-line dx" aria-hidden="true">
        {[...text].map((c, i) =>
          c === " " ? (
            <i key={i} />
          ) : (
            <span className="fit-c" key={i}>
              <span className="fit-l" style={{ "--i": n++ } as React.CSSProperties}>
                {c}
              </span>
            </span>
          ),
        )}
      </span>
    </span>
  );
}
