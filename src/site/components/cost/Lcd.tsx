"use client";

import { useEffect, useRef } from "react";
import { gsap, reduced } from "@/site/lib/motion";
import { money } from "@/site/lib/pricing";
import { store } from "@/site/lib/store";

/*
  The figure on the display. The page is sent with the real number in it, so a reader without scripts and a
  search engine both see the answer; once the curtain lifts, it is keyed in again from zero.
*/
export default function Lcd({ usd }: { usd: number }) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || reduced()) return;
    const s = { v: 0 };
    let tween: gsap.core.Tween | null = null;
    const run = (delay: number) => {
      tween = gsap.to(s, {
        v: usd,
        duration: 1.25,
        delay,
        ease: "power3.out",
        onStart: () => {
          el.textContent = money(0);
        },
        onUpdate: () => {
          el.textContent = money(s.v);
        },
      });
    };
    let un: (() => void) | null = null;
    // Arriving through a curtain, the page is mounted a moment before it can be seen.
    if (store.get().ready) run(0.55);
    else
      un = store.subscribe(() => {
        if (!store.get().ready) return;
        un?.();
        un = null;
        run(0.2);
      });
    return () => {
      un?.();
      tween?.kill();
      el.textContent = money(usd);
    };
  }, [usd]);

  return (
    <span ref={ref} suppressHydrationWarning>
      {money(usd)}
    </span>
  );
}
