"use client";

import { useEffect, useRef } from "react";
import { finePointer, reduced } from "@/site/lib/motion";

/* A small dot that trails the pointer and opens into a label over anything with data-cursor. */
export default function Cursor() {
  const root = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = root.current;
    const lab = label.current;
    if (!el || !lab || !finePointer()) return;

    document.documentElement.classList.add("has-cursor");
    const k = reduced() ? 1 : 0.2;
    let x = -100;
    let y = -100;
    let tx = -100;
    let ty = -100;
    let raf = 0;

    const step = () => {
      x += (tx - x) * k;
      y += (ty - y) * k;
      el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
      raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.3 ? requestAnimationFrame(step) : 0;
    };
    const move = (e: PointerEvent) => {
      tx = e.clientX;
      ty = e.clientY;
      const target = e.target as Element | null;
      const tagged = target?.closest?.<HTMLElement>("[data-cursor]");
      const text = tagged?.dataset.cursor;
      if (text) {
        if (lab.textContent !== text) lab.textContent = text;
        el.classList.add("is-label");
      } else {
        el.classList.remove("is-label");
      }
      el.classList.toggle("is-link", !text && !!target?.closest?.("a, button, label, [role=button], textarea, input"));
      el.classList.add("is-on");
      if (!raf) raf = requestAnimationFrame(step);
    };
    const leave = () => el.classList.remove("is-on");

    window.addEventListener("pointermove", move, { passive: true });
    document.documentElement.addEventListener("pointerleave", leave);
    return () => {
      window.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", leave);
      cancelAnimationFrame(raf);
      document.documentElement.classList.remove("has-cursor");
    };
  }, []);

  return (
    <div className="cursor" ref={root} aria-hidden="true">
      <i className="cursor__dot" />
      <span className="cursor__label mono" ref={label} />
    </div>
  );
}
