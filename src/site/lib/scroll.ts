import type Lenis from "lenis";
import { clamp, ease } from "./motion";

let lenis: Lenis | null = null;

export const setLenis = (l: Lenis | null) => {
  lenis = l;
};
export const getLenis = () => lenis;

export const pageTop = (el: Element) => el.getBoundingClientRect().top + window.scrollY;
export const isStatic = () => document.documentElement.classList.contains("is-static");

export function scrollToY(y: number, duration = 1.4) {
  if (lenis) lenis.scrollTo(y, { duration, easing: ease.inOutCubic, force: true, lock: false });
  else window.scrollTo({ top: y, behavior: isStatic() ? "auto" : "smooth" });
}

export function scrollToId(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  const y = pageTop(el);
  scrollToY(y, clamp(Math.abs(y - window.scrollY) / 3200, 1.2, 3.2));
}

/*
  Fly to a client world and land once its dive has finished and its name is on screen.
  Going a long way means falling through every gate in between, which is the point.
*/
export function diveTo(id: string) {
  const el = document.getElementById(`w-${id}`);
  if (!el) return;
  const dive = el.querySelector<HTMLElement>("[data-dive]");
  const top = pageTop(el);
  const length = dive ? dive.offsetHeight - window.innerHeight : 0;
  const land = isStatic() ? top : top + length * 0.31;
  scrollToY(land, clamp(Math.abs(land - window.scrollY) / 2400, 2, 4.5));
}
