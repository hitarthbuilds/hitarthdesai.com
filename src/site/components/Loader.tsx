"use client";

import { useEffect, useRef, useState } from "react";
import { gsap, reduced, seenBefore } from "@/site/lib/motion";
import { worlds } from "@/site/lib/site";
import { store } from "@/site/lib/store";

/*
  The first arrival. Seven columns; while the typefaces load, each letter of the name spins through
  seven client typefaces and lands on its own. Then the columns lift. It plays once per tab.
*/
export default function Loader() {
  const root = useRef<HTMLDivElement>(null);
  const count = useRef<HTMLSpanElement>(null);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    const el = root.current;
    const finish = () => {
      document.documentElement.classList.add("is-ready");
      store.set({ ready: true });
    };
    // Only the first arrival in a tab gets the count. After that the shell opens each page with its own curtain.
    if (seenBefore()) {
      setGone(true);
      return;
    }
    if (!el || reduced()) {
      finish();
      setGone(true);
      return;
    }
    try {
      sessionStorage.setItem("hd-seen", "1");
    } catch {
      /* private mode: the loader simply plays again next time */
    }

    let dead = false;
    const state = { v: 0 };
    const letters = Array.from(el.querySelectorAll<HTMLElement>(".loader__l"));
    const ids = worlds.map((w) => w.id);
    const paint = () => {
      if (count.current) count.current.textContent = String(Math.round(state.v)).padStart(3, "0");
    };

    // A letter settles once the count passes its seventh.
    const spin = window.setInterval(() => {
      letters.forEach((l, i) => {
        const settled = state.v >= ((i + 1) / letters.length) * 96;
        l.dataset.f = settled ? ids[i] : ids[Math.floor(Math.random() * ids.length)];
        l.classList.toggle("is-set", settled);
      });
    }, 85);

    const first = gsap.to(state, { v: 84, duration: 1.7, ease: "power2.out", onUpdate: paint });
    const fontsIn = (document.fonts?.ready ?? Promise.resolve()).catch(() => undefined);
    const beat = new Promise((r) => window.setTimeout(r, 1700));

    Promise.all([fontsIn, beat]).then(() => {
      if (dead) return;
      gsap.to(state, {
        v: 100,
        duration: 0.55,
        ease: "power2.inOut",
        onUpdate: paint,
        onComplete: () => {
          window.clearInterval(spin);
          letters.forEach((l, i) => {
            l.dataset.f = ids[i];
            l.classList.add("is-set");
          });
          gsap
            .timeline({ delay: 0.35, onComplete: () => !dead && setGone(true) })
            .to(el.querySelectorAll(".loader__ui"), { autoAlpha: 0, y: -12, duration: 0.45, ease: "power2.in", stagger: 0.03 })
            .add(finish, "-=0.1")
            .to(el.querySelectorAll(".loader__col"), { yPercent: -101, duration: 1.15, ease: "expo.inOut", stagger: 0.055 }, "<");
        },
      });
    });

    return () => {
      dead = true;
      window.clearInterval(spin);
      first.kill();
      gsap.killTweensOf(state);
    };
  }, []);

  if (gone) return null;

  return (
    <div className="loader" ref={root} aria-hidden="true">
      <div className="loader__cols">
        {worlds.map((w) => (
          <i className="loader__col" key={w.id} />
        ))}
      </div>
      <p className="loader__name loader__ui">
        {worlds.map((w, i) => (
          <span className="loader__l" data-f={w.id} key={i}>
            {w.letter}
          </span>
        ))}
      </p>
      <p className="loader__label loader__ui mono">
        <span>Hitarth Desai</span>
        <span>Websites · Software · AI systems</span>
      </p>
      <p className="loader__count loader__ui">
        <span ref={count}>000</span>
      </p>
    </div>
  );
}
