"use client";

import { Fragment, useEffect, useRef } from "react";
import { clamp, onFrame, scrubbing, smooth } from "@/lib/ticker";
import { Liquid } from "@/components/fx/Liquid";

type Word = { w: string; mark?: boolean };
export type Figure = { value: number; label: string };

const plain = (s: string): Word[] => s.split(" ").map((w) => ({ w }));
const WORDS: Word[] = [
  ...plain("I build the layer that makes LLMs"),
  { w: "reliable", mark: true },
  ...plain("in production. From models that demo well to systems that survive"),
  { w: "real", mark: true },
  { w: "traffic.", mark: true },
];
const pad = (n: number) => String(n).padStart(2, "0");

/**
 * The statement. On desktops it is held in place for a short stretch of scrolling: a portrait in
 * its own column, the sentence lighting up a word at a time as you scroll, and four figures that
 * count up at the end. Elsewhere it is an ordinary section, and without scripting or motion the
 * sentence is simply set in full.
 */
export function Statement({ figures }: { figures: Figure[] }) {
  const pin = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const box = pin.current!;
    const el = text.current!;
    const words = [...el.querySelectorAll<HTMLElement>("[data-t]")];
    const counts = [...box.querySelectorAll<HTMLElement>("[data-n]")];
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    if (reduced.matches) return;
    el.dataset.live = "";
    let lit = 0;
    let counted = -1;
    const off = onFrame(() => {
      const r = box.getBoundingClientRect();
      if (r.top > innerHeight || r.bottom < 0) return;
      let p: number;
      // After the dive (Dive.tsx) the stage is already standing when the cover lets go, and the
      // words wait for that; otherwise they start as the stage comes up past the middle of the screen.
      const lead = Number(box.dataset.lead || 0);
      if (scrubbing() && lead) p = clamp((-r.top - lead * 0.86) / (r.height - innerHeight - lead * 0.86) / 0.8);
      else if (scrubbing()) p = clamp((innerHeight * 0.55 - r.top) / (r.height - innerHeight * 0.45) / 0.8);
      else {
        const t = el.getBoundingClientRect();
        p = clamp((innerHeight * 0.86 - t.top) / (t.height + innerHeight * 0.34));
      }
      const n = Math.round(clamp(p / 0.82) * words.length);
      if (n !== lit) {
        for (let i = Math.min(n, lit); i < Math.max(n, lit); i++) words[i].classList.toggle("is-lit", i < n);
        lit = n;
      }
      const c = smooth(clamp((p - 0.5) / 0.46));
      if (Math.abs(c - counted) > 0.004 || (c === 1 && counted !== 1)) {
        counted = c;
        for (const node of counts) node.textContent = pad(Math.round(Number(node.dataset.n) * c));
      }
    });
    return () => {
      off();
      delete el.dataset.live;
      for (const w of words) w.classList.remove("is-lit");
      for (const node of counts) node.textContent = pad(Number(node.dataset.n));
    };
  }, []);

  return (
    <section className="st" id="statement" data-tone="light" aria-labelledby="st-title">
      <div className="st-pin" ref={pin}>
        <div className="st-stage">
          <p className="mono kick st-kick">
            <b>(01) Statement</b>
            <span>InfraDock AI · Surat, India</span>
          </p>
          <figure className="st-fig">
            <img src="/media/hero-portrait.webp" alt="Hitarth Desai smiling in a black-and-white portrait." width={1254} height={1254} decoding="async" />
            <Liquid />
            <figcaption className="mono">
              <span>Hitarth Desai</span>
              <span>21.17° N, 72.83° E</span>
            </figcaption>
          </figure>
          <div className="st-main">
            <h2 className="sr-only" id="st-title">
              I build the layer that makes LLMs reliable in production. From models that demo well to systems that survive real traffic.
            </h2>
            <p className="st-text serif" ref={text} aria-hidden="true">
              {WORDS.map((t, i) => (
                <Fragment key={i}>
                  <span className={t.mark ? "st-w st-w--mk" : "st-w"} data-t="">
                    {t.w}
                  </span>{" "}
                </Fragment>
              ))}
            </p>
            <ul className="st-figs">
              {figures.map((f) => (
                <li key={f.label}>
                  <b className="dx" data-n={f.value}>
                    {pad(f.value)}
                  </b>
                  <span className="mono">{f.label}</span>
                </li>
              ))}
              <li>
                <b className="dx">
                  Gold
                </b>
                <span className="mono">International powerlifting</span>
              </li>
            </ul>
          </div>
        </div>
      </div>
      <div className="st-cols">
        <h3 className="st-h dx" data-reveal="up">
          Behind the <span className="mk">model<i className="dot">.</i></span>
        </h3>
        <p data-reveal="up">I build the infrastructure that turns messy documents into data people can use. At InfraDock AI, that means extraction, validation and a path for human review.</p>
        <div data-reveal="up">
          <p>The same discipline goes into client work: websites, software and SaaS products, built from scratch.</p>
          <a className="btn" href="/services">
            <span className="roll">
              <span>See services</span>
              <span aria-hidden="true">See services</span>
            </span>
            <i aria-hidden="true">→</i>
          </a>
        </div>
      </div>
    </section>
  );
}
