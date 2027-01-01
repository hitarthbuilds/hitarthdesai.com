/**
 * One animation loop for the whole site. Motion drives the smooth scroll first (`setPre`), then every
 * subscriber runs in priority order: scroll-driven sections around 0, the WebGL layers (the smoke and
 * the liquid photographs) from 90, so those are always drawn after the sections have moved this frame.
 */
type Fn = (time: number, delta: number) => void;

const subs: { fn: Fn; priority: number }[] = [];
let pre: Fn | null = null;
let raf = 0;
let last = 0;

const loop = (time: number) => {
  const delta = Math.min(0.05, last ? (time - last) / 1000 : 0.016);
  last = time;
  pre?.(time, delta);
  for (let i = 0; i < subs.length; i++) subs[i].fn(time, delta);
  raf = pre || subs.length ? requestAnimationFrame(loop) : 0;
};
const kick = () => {
  if (!raf && typeof requestAnimationFrame === "function") {
    last = 0;
    raf = requestAnimationFrame(loop);
  }
};

export function setPre(fn: Fn | null) {
  pre = fn;
  kick();
}

export function onFrame(fn: Fn, priority = 0) {
  const entry = { fn, priority };
  subs.push(entry);
  subs.sort((a, b) => a.priority - b.priority);
  kick();
  return () => {
    const i = subs.indexOf(entry);
    if (i >= 0) subs.splice(i, 1);
  };
}

export const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const smooth = (t: number) => t * t * (3 - 2 * t);

/** How far a tall section has travelled past the top of the screen: 0 as it pins, 1 as it lets go. */
export function pinProgress(el: HTMLElement) {
  const r = el.getBoundingClientRect();
  return clamp(-r.top / Math.max(1, r.height - innerHeight));
}

/** True while the page is allowed to run scroll-scrubbed motion at desktop size. */
export function scrubbing(minWidth = 900) {
  const c = document.documentElement.classList;
  return c.contains("scrub") && !c.contains("reveal-fallback") && innerWidth >= minWidth;
}
