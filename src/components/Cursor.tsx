"use client";

import { useEffect, useRef } from "react";

const MAGNETIC = "[data-magnetic], .contact-pill, .btn--hi";
const INTERACTIVE = "a, button, summary, [role='tab'], [role='radio'], label";
const TYPING = "input, textarea, select";

/**
 * A thin red ring that trails the pointer. It opens over links, becomes a labelled disc over
 * anything marked data-cursor ("View", "Open"), and gets out of the way over form fields. The main
 * buttons lean a little toward the pointer. Fine pointers only, never under reduced motion, and
 * the system cursor is always left as it is.
 */
export function Cursor() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!matchMedia("(hover:hover) and (pointer:fine)").matches || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const el = ref.current!;
    const label = el.querySelector<HTMLElement>(".cursor-label")!;
    let x = -100,
      y = -100,
      cx = -100,
      cy = -100,
      frame = 0,
      visible = false;
    let magnet: HTMLElement | null = null;

    const tick = () => {
      cx += (x - cx) * 0.18;
      cy += (y - cy) * 0.18;
      el.style.transform = `translate3d(${cx.toFixed(2)}px,${cy.toFixed(2)}px,0)`;
      frame = Math.abs(x - cx) + Math.abs(y - cy) > 0.1 ? requestAnimationFrame(tick) : 0;
    };
    const release = () => {
      if (!magnet) return;
      magnet.style.translate = "";
      magnet.classList.remove("is-magnet");
      magnet = null;
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      x = e.clientX;
      y = e.clientY;
      if (!visible) {
        visible = true;
        cx = x;
        cy = y;
        el.classList.add("is-visible");
      }
      if (!frame) frame = requestAnimationFrame(tick);
      if (magnet) {
        const r = magnet.getBoundingClientRect();
        magnet.style.translate = `${((x - (r.left + r.width / 2)) * 0.22).toFixed(1)}px ${((y - (r.top + r.height / 2)) * 0.3).toFixed(1)}px`;
      }
    };
    const onOver = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (!target?.closest) return;
      const labelled = target.closest<HTMLElement>("[data-cursor]");
      const text = labelled?.dataset.cursor ?? "";
      if (label.textContent !== text) label.textContent = text;
      el.classList.toggle("is-label", !!text);
      el.classList.toggle("is-text", !text && !!target.closest(TYPING));
      el.classList.toggle("is-link", !text && !!target.closest(INTERACTIVE));
      el.classList.toggle("is-on-red", target.closest<HTMLElement>("[data-tone]")?.dataset.tone === "red" || !!target.closest(".btn--hi, .contact-pill"));
      const next = target.closest<HTMLElement>(MAGNETIC);
      if (next !== magnet) {
        release();
        if (next) {
          magnet = next;
          magnet.classList.add("is-magnet");
        }
      }
    };
    const onLeave = () => {
      visible = false;
      el.classList.remove("is-visible");
      release();
    };
    const onDown = () => el.classList.add("is-down");
    const onUp = () => el.classList.remove("is-down");

    addEventListener("pointermove", onMove, { passive: true });
    addEventListener("pointerover", onOver, { passive: true });
    addEventListener("pointerdown", onDown, { passive: true });
    addEventListener("pointerup", onUp, { passive: true });
    document.addEventListener("pointerleave", onLeave);
    return () => {
      cancelAnimationFrame(frame);
      release();
      removeEventListener("pointermove", onMove);
      removeEventListener("pointerover", onOver);
      removeEventListener("pointerdown", onDown);
      removeEventListener("pointerup", onUp);
      document.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  return (
    <div className="cursor" ref={ref} aria-hidden="true">
      <span className="cursor-disc">
        <span className="cursor-label" />
      </span>
    </div>
  );
}
