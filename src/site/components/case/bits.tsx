"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { reduced, ScrollTrigger } from "@/site/lib/motion";
import { presetQuote } from "@/site/lib/pricing";
import type { Preset } from "@/site/lib/site";
import { store } from "@/site/lib/store";
import { useGo } from "../Shell";
import { Arrow } from "../ui";

/* Loads this build into the quote builder and travels to the pricing page. */
export function PriceIt({ preset, like, className = "btn", children }: { preset: Preset; like: string | null; className?: string; children?: ReactNode }) {
  const go = useGo();
  return (
    <button
      type="button"
      className={className}
      data-magnetic=""
      onClick={(e) => {
        store.set({ quote: presetQuote(preset, like) });
        go("/pricing#quote", { x: e.clientX, y: e.clientY });
      }}
    >
      {children ?? "Price one like it"} <Arrow dir="right" />
    </button>
  );
}

/*
  A sideways run. The section is as tall as the run is long, its inside stays put, and scrolling down moves the run left.
  On small screens, and without motion, it is an ordinary strip you swipe.
*/
export function Rail({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = root.current;
    const tr = track.current;
    if (!el || !tr || reduced() || window.matchMedia("(max-width: 900px)").matches) return;
    let dist = 0;
    const measure = () => {
      dist = Math.max(0, tr.scrollWidth - window.innerWidth);
      el.style.height = `${window.innerHeight + dist}px`;
    };
    measure();
    el.classList.add("is-live");
    const st = ScrollTrigger.create({
      trigger: el,
      start: "top top",
      end: "bottom bottom",
      scrub: true,
      onRefreshInit: measure,
      onUpdate: (self) => {
        tr.style.transform = `translate3d(${(-self.progress * dist).toFixed(1)}px,0,0)`;
      },
    });
    return () => {
      st.kill();
      el.classList.remove("is-live");
      el.style.height = "";
      tr.style.transform = "";
    };
  }, []);

  return (
    <div className="c-rail" ref={root}>
      <div className="c-rail__pin">
        <div className="c-rail__track" ref={track}>
          {children}
        </div>
      </div>
    </div>
  );
}
