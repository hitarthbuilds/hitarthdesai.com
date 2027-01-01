"use client";

import { useEffect, useRef } from "react";
import { clamp, onFrame, scrubbing, smooth } from "@/lib/ticker";

/** The right-hand stem of the last H of "Hitarth", as fractions of that letter's box. */
const STEM = { x0: 0.6795, x1: 0.9489, y0: 0.103, y1: 0.865 };
/** How long the cover is held, and how much of that the statement spends opening, in window heights. */
const HOLD = 1.5;
const LEAD = 0.6;

/**
 * The dive. On a desktop the cover is held while the page is scrolled and the camera pushes into the
 * masthead, straight at the last H of the first name. Its right-hand stem is the same ivory as the
 * next page, so at the end of the push the stem simply opens: it widens into a window onto the
 * statement, which is already standing behind it, until the window is the whole screen. There is
 * never an empty screen in between, and nothing is laid over anything else: the cover only scales,
 * and the statement is cut to the window.
 *
 * It runs under the class `dive` on the root. The boot script in the layout sets that before the
 * first paint on a desktop, so the page is laid out for it from the start, and this component keeps
 * it true to the window from then on. Without scripting, under reduced motion, on a phone or in a
 * short window the class is absent and the cover and the statement simply follow each other down
 * the page; if anything here fails, the class is taken away and the same happens.
 */
export function Dive() {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const cv = ref.current?.closest<HTMLElement>(".cv");
    const dv = cv?.parentElement;
    const st = dv?.nextElementSibling as HTMLElement | null;
    const pin = st?.querySelector<HTMLElement>(".st-pin");
    if (!cv || !dv || !st || !pin || !dv.classList.contains("dv") || !st.classList.contains("st")) return;
    const root = document.documentElement;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");

    let on = root.classList.contains("dive");
    let stem: { x: number; y: number; w: number; h: number } | null = null;
    let measuredAt = "";
    let unfit = "";
    let state = "";

    // Where the stem is, in the cover's own coordinates, read with the cover at rest.
    const measure = () => {
      const letter = cv.querySelectorAll<HTMLElement>(".cv-name-1 .fit-c")[6];
      if (!letter) return (stem = null);
      const held = cv.style.transform;
      cv.style.transform = "none";
      const c = cv.getBoundingClientRect();
      const b = letter.getBoundingClientRect();
      cv.style.transform = held;
      const em = parseFloat(getComputedStyle(letter).fontSize) || 0;
      // The letter sits inside a padded mask: .08em above it and .2em below.
      const top = b.top + em * 0.08;
      const height = b.height - em * 0.28;
      if (b.width < 8 || height < 8) return (stem = null);
      stem = {
        x: b.left - c.left + b.width * STEM.x0,
        y: top - c.top + height * STEM.y0,
        w: b.width * (STEM.x1 - STEM.x0),
        h: height * (STEM.y1 - STEM.y0),
      };
    };

    const clear = () => {
      cv.style.transform = cv.style.transformOrigin = "";
      st.style.clipPath = "";
      st.style.removeProperty("--dq");
      delete pin.dataset.lead;
      state = "";
    };
    const set = (next: boolean) => {
      if (next === on) return;
      on = next;
      root.classList.toggle("dive", on);
      if (!on) clear();
      else measuredAt = "";
    };

    const frame = () => {
      const W = innerWidth;
      const H = innerHeight;
      const key = `${W}x${H}`;
      const want = scrubbing() && H >= 600 && !reduced.matches && unfit !== key;
      if (want !== on) set(want);
      if (!on) return;
      if (key !== measuredAt) {
        measuredAt = key;
        measure();
        // Without the letter to aim at there is no dive at this size: the page goes back to plain.
        if (!stem) {
          unfit = key;
          return set(false);
        }
        pin.dataset.lead = String(Math.round(H * LEAD));
      }
      const r = dv.getBoundingClientRect();
      const travel = r.height - H;
      if (!stem || travel <= 0) return;
      const y = -r.top;
      // Past the end the statement stands by itself; before the start nothing has moved.
      if (y >= travel) {
        if (state !== "done") {
          state = "done";
          cv.style.transform = "";
          st.style.clipPath = "none";
          st.style.setProperty("--dq", "1");
        }
        return;
      }
      if (y <= 0) {
        if (state !== "rest") {
          state = "rest";
          cv.style.transform = "";
          st.style.clipPath = "";
          st.style.setProperty("--dq", "0");
        }
        return;
      }
      state = "run";
      const open = travel - H * LEAD;
      const p = clamp(y / open);
      const q = clamp((y - open) / (H * LEAD));
      // The push: slow to start, then quickening, and still moving while the stem opens.
      // It goes in far enough for the stem to stand the full height of the window, as a pillar.
      const reach = clamp((H * 1.04) / stem.h, 4.2, 10);
      const s = Math.exp(Math.log(reach) * Math.pow(p, 1.45)) * (1 + 0.45 * q);
      const e = smooth(clamp(p * 1.15));
      const cx = stem.x + stem.w / 2;
      const cy = stem.y + stem.h / 2;
      const tx = (W / 2 - cx) * e;
      const ty = (H / 2 - cy) * e;
      cv.style.transformOrigin = `${cx.toFixed(2)}px ${cy.toFixed(2)}px`;
      cv.style.transform = `translate3d(${tx.toFixed(2)}px,${ty.toFixed(2)}px,0) scale(${s.toFixed(4)})`;

      if (q <= 0) {
        st.style.clipPath = "";
        st.style.setProperty("--dq", "0");
        return;
      }
      // The window starts as the stem exactly and outruns the letters around it.
      const g = q * q * (3 - 2 * q) * (0.35 + 0.65 * q);
      const hw = (stem.w * s) / 2 - 1 + (W * 0.5 + 5 - (stem.w * s) / 2) * g;
      const hh = Math.min(H * 0.5 + 4, (stem.h * s) / 2 - 1 + (H * 0.5 + 5 - (stem.h * s) / 2) * Math.min(1, g * 1.5));
      const mx = cx + tx + (W / 2 - (cx + tx)) * g;
      const my = cy + ty + (H / 2 - (cy + ty)) * g;
      const b = st.getBoundingClientRect();
      const top = Math.max(0, my - hh - b.top);
      const left = Math.max(0, mx - hw - b.left);
      const right = Math.max(0, b.right - (mx + hw));
      const bottom = Math.max(0, b.bottom - (my + hh));
      st.style.clipPath = `inset(${top.toFixed(1)}px ${right.toFixed(1)}px ${bottom.toFixed(1)}px ${left.toFixed(1)}px)`;
      st.style.setProperty("--dq", q.toFixed(4));
    };

    let broken = false;
    const safe = () => {
      if (broken) return;
      try {
        frame();
      } catch {
        broken = true;
        set(false);
        root.classList.remove("dive");
      }
    };
    const off = onFrame(safe, -5);
    // The name is fitted to the page once its face has loaded, which moves the stem.
    const again = () => (measuredAt = unfit = "");
    document.fonts?.ready.then(again).catch(() => {});
    const ro = new ResizeObserver(again);
    const name = cv.querySelector(".cv-name");
    if (name) ro.observe(name);
    safe();
    return () => {
      off();
      ro.disconnect();
      set(false);
      root.classList.remove("dive");
      clear();
    };
  }, []);

  return <i ref={ref} hidden />;
}
