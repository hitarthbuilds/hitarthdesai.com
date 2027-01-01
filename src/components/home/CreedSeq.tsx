"use client";

import { useEffect, useRef } from "react";
import { clamp, onFrame, scrubbing, smooth } from "@/lib/ticker";

const CARDS = [
  { word: "Never", tone: "dark", look: "" },
  { word: "beg", stop: true, tone: "light", look: "" },
  { word: "Never", tone: "night", look: "cq-card--line" },
  { word: "explain", stop: true, tone: "red", look: "" },
];
/** Where each later card starts to come over the one before, and how long that takes, as parts of the hold. */
const STARTS = [0, 0.05, 0.29, 0.53];
const SWEEP = 0.17;
const LIFT = 0.77;

/**
 * The creed as a title sequence. On a desktop the chapter is held while the page is scrolled, and
 * its four words are dealt one to a screen: each on its own ground, cut in along the slanted edge of
 * the H mark, the word rising a letter at a time and closing in slowly while it is held. When the
 * fourth has had its turn the cards are drawn off the same way and the chapter itself is standing
 * underneath, its headline rising as it is uncovered.
 *
 * Only one card is ever in view at a point on the screen, each is solid, and the chapter below takes
 * no clicks until it is uncovered. It runs under the class `seq` on the root, which the boot script
 * in the layout sets before the first paint on a desktop and this component keeps true to the
 * window: without scripting, under reduced motion, on a phone, or in a window too short to hold the
 * chapter, the cards are not drawn at all and the chapter is an ordinary section.
 */
export function CreedSeq() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const seq = ref.current!;
    const sec = seq.closest<HTMLElement>(".creed");
    const pin = sec?.parentElement;
    if (!sec || !pin || !pin.classList.contains("cq")) return;
    const root = document.documentElement;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const cards = [...seq.querySelectorAll<HTMLElement>(".cq-card")];
    const words = cards.map((c) => c.querySelector<HTMLElement>(".cq-word")!);

    let on = root.classList.contains("seq");
    let sized = "";
    let fits = true;
    const last = new Map<string, string>();
    const put = (el: HTMLElement, i: number, name: string, v: number) => {
      const s = v.toFixed(4);
      const k = `${i}${name}`;
      if (last.get(k) === s) return;
      last.set(k, s);
      el.style.setProperty(name, s);
    };

    // Each word is set as large as its card allows: most of the width, or most of the height.
    const size = () => {
      for (const w of words) {
        w.style.fontSize = "100px";
        const at100 = w.scrollWidth || 1;
        w.style.fontSize = `${Math.min((innerWidth * 0.84 * 100) / at100, innerHeight * 0.58).toFixed(1)}px`;
      }
    };
    const clear = () => {
      last.clear();
      sec.style.removeProperty("--co");
      sec.style.removeProperty("--ci");
      cards.forEach((c) => ["--t", "--r", "--z"].forEach((n) => c.style.removeProperty(n)));
    };

    const frame = () => {
      const key = `${innerWidth}x${innerHeight}`;
      const able = scrubbing() && innerHeight >= 600 && !reduced.matches;
      if (able && key !== sized) {
        sized = key;
        // In a window too short to hold the chapter it is left to scroll like any other section.
        // (Its own height is the same whether or not it is being held.)
        fits = sec.offsetHeight <= innerHeight + 2;
        if (on && fits) size();
      }
      const want = able && fits;
      if (want !== on) {
        on = want;
        root.classList.toggle("seq", on);
        if (on) size();
        else clear();
      }
      if (!on) return;
      const H = innerHeight;
      const r = pin.getBoundingClientRect();
      if (r.top > H * 1.2 || r.bottom < -H * 0.2) return;
      const arrive = clamp(1 - r.top / H);
      const p = clamp(-r.top / Math.max(1, r.height - H));
      cards.forEach((c, i) => {
        const t = i ? smooth(clamp((p - STARTS[i]) / SWEEP)) : 1;
        const rise = i ? clamp((t - 0.25) / 0.75) : smooth(clamp((arrive - 0.45) / 0.55));
        const until = i < cards.length - 1 ? STARTS[i + 1] + SWEEP : LIFT + 0.2;
        const life = i ? clamp((p - STARTS[i]) / (until - STARTS[i])) : clamp((arrive - 0.45 + p * 2.6) / 1.5);
        put(c, i, "--t", t);
        put(c, i, "--r", rise);
        put(c, i, "--z", life);
      });
      const lift = clamp((p - LIFT) / 0.2);
      put(sec, 9, "--co", smooth(lift));
      put(sec, 9, "--ci", clamp((lift - 0.3) / 0.7));
    };

    let broken = false;
    const safe = () => {
      if (broken) return;
      try {
        frame();
      } catch {
        broken = true;
        on = false;
        root.classList.remove("seq");
        clear();
      }
    };
    const off = onFrame(safe, -4);
    const again = () => (sized = "");
    document.fonts?.ready.then(again).catch(() => {});
    safe();
    return () => {
      off();
      root.classList.remove("seq");
      clear();
    };
  }, []);

  return (
    <div className="cq-seq" ref={ref} aria-hidden="true">
      {CARDS.map((c, i) => (
        <div key={i} className={`cq-card ${c.look}`.trim()} data-tone={c.tone}>
          <p className="cq-top mono">
            <b>The creed</b>
            <span>
              0{i + 1} <i /> 04
            </span>
          </p>
          <span className="cq-word dx">
            {[...c.word].map((l, k) => (
              <span key={k} style={{ "--i": k } as React.CSSProperties}>
                {l}
              </span>
            ))}
            {c.stop && (
              <span className="dot" style={{ "--i": c.word.length } as React.CSSProperties}>
                .
              </span>
            )}
          </span>
          <p className="cq-foot mono">
            {CARDS.map((w, k) => (
              <b key={k} className={k === i ? "is-now" : k < i ? "is-said" : ""}>
                {w.word}
                {w.stop ? "." : ""}
              </b>
            ))}
          </p>
        </div>
      ))}
    </div>
  );
}
