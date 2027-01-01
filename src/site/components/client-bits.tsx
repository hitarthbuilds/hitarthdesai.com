"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { gsap, reduced, ScrollTrigger } from "@/site/lib/motion";
import { lakh, money } from "@/site/lib/pricing";
import { store, useStore } from "@/site/lib/store";
import { splitWords } from "./ui";

/* The time in Surat. */
export function Clock() {
  const [time, setTime] = useState("--:--");
  useEffect(() => {
    const tick = () => {
      try {
        setTime(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date()));
      } catch {
        setTime("--:--");
      }
    };
    tick();
    const id = window.setInterval(tick, 20000);
    return () => window.clearInterval(id);
  }, []);
  return <b className="clock">{time}</b>;
}

/* A price in the visitor's chosen currency. With `roll`, it counts to its value the first time it is seen and whenever it changes. */
export function Money({ usd, prefix = "", roll = false, className }: { usd: number; prefix?: string; roll?: boolean; className?: string }) {
  const cur = useStore((s) => s.cur);
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef({ v: roll ? 0 : usd });
  const seen = useRef(!roll);

  useEffect(() => {
    const el = ref.current;
    if (!el || !roll || reduced()) {
      shown.current.v = usd;
      return;
    }
    const run = () =>
      gsap.to(shown.current, {
        v: usd,
        duration: 1.1,
        ease: "power3.out",
        overwrite: true,
        onUpdate: () => {
          el.textContent = prefix + money(shown.current.v, cur);
        },
      });
    if (seen.current) {
      run();
      return;
    }
    const io = new IntersectionObserver(
      ([en]) => {
        if (!en.isIntersecting) return;
        seen.current = true;
        io.disconnect();
        run();
      },
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [usd, cur, roll, prefix]);

  return (
    <span ref={ref} className={className} suppressHydrationWarning>
      {prefix + money(roll && !seen.current ? 0 : usd, cur)}
    </span>
  );
}

export function Lakh({ usd }: { usd: number }) {
  return <span>{lakh(usd)}</span>;
}

/* The USD / INR switch. One setting for every price on the page. */
export function CurrencySwitch({ className = "" }: { className?: string }) {
  const cur = useStore((s) => s.cur);
  return (
    <div className={`cur mono ${className}`} role="group" aria-label="Currency">
      {(["usd", "inr"] as const).map((c) => (
        <button key={c} type="button" className={cur === c ? "is-on" : ""} aria-pressed={cur === c} onClick={() => store.set({ cur: c })}>
          {c.toUpperCase()}
        </button>
      ))}
    </div>
  );
}

/* Words that light up one after another as the paragraph crosses the screen. */
export function ScrubText({ text, as = "p", className = "", start = "top 82%", end = "bottom 48%" }: { text: string; as?: "p" | "blockquote" | "div"; className?: string; start?: string; end?: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const Tag = as as "p";
  const words = splitWords(text);

  useEffect(() => {
    const el = ref.current;
    if (!el || reduced()) return;
    el.style.setProperty("--p", "0");
    const st = ScrollTrigger.create({
      trigger: el,
      start,
      end,
      scrub: true,
      onUpdate: (self) => el.style.setProperty("--p", self.progress.toFixed(4)),
    });
    return () => {
      st.kill();
      el.style.removeProperty("--p");
    };
  }, [start, end]);

  return (
    <Tag ref={ref} className={`scrub ${className}`} style={{ "--n": words.length } as CSSProperties}>
      {words.flatMap((w, i) => [
        <span className={w.italic ? "sw em" : "sw"} key={i} style={{ "--i": i } as CSSProperties}>
          {w.word}
        </span>,
        i < words.length - 1 ? " " : null,
      ])}
    </Tag>
  );
}
