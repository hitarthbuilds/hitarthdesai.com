"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { track } from "@/lib/analytics";
import { gsap, reduced } from "@/site/lib/motion";
import { addonApplies, computeQuote, money, quoteAsText, type Quote } from "@/site/lib/pricing";
import { scrollToId } from "@/site/lib/scroll";
import { pricing as P } from "@/site/lib/site";
import { store, useStore } from "@/site/lib/store";
import { CurrencySwitch, Money } from "./client-bits";
import { BRIEF_KEY } from "./EnquiryForm";
import { Arrow, Split } from "./ui";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const STEPS = [
  { title: "Brief.", text: "Tell me what you need and what it has to do, in your own words. A few lines is enough to start." },
  { title: "Scope.", text: "You get a written scope and a price. The landing page and the care plan are fixed; everything else is quoted before any work starts." },
  { title: "Build.", text: "Designed and built from scratch by the person you briefed. No templates, no hand-offs." },
  { title: "Launch.", text: "It goes live on your domain. The care plan keeps it running and looks after the leads it brings in." },
];

/* Two fixed prices from hitarthdesai.com, then a builder that adds up the rest and prints it as a receipt. */
export default function Pricing() {
  const quote = useStore((s) => s.quote);
  const cur = useStore((s) => s.cur);
  const r = useMemo(() => computeQuote(quote), [quote]);
  const [status, setStatus] = useState("");
  const [stamp, setStamp] = useState({ ref: "Q-000000", date: "" });
  const paper = useRef<HTMLDivElement>(null);

  // The receipt number and date are the visitor's own, so they are made in the browser.
  useEffect(() => {
    const d = new Date();
    const two = (n: number) => String(n).padStart(2, "0");
    setStamp({
      ref: `Q-${String(d.getFullYear()).slice(2)}${two(d.getMonth() + 1)}${two(d.getDate())}-${1000 + Math.floor(Math.random() * 9000)}`,
      date: `${two(d.getDate())} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`,
    });
  }, []);

  // Every change feeds the paper out again, like a till.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!paper.current || reduced()) return;
    gsap.fromTo(paper.current, { y: -18, rotate: 0.2 }, { y: 0, rotate: 0.6, duration: 0.7, ease: "elastic.out(1, 0.6)", overwrite: true });
    gsap.fromTo(paper.current.querySelectorAll(".row, .total, .cap"), { opacity: 0, y: -6 }, { opacity: 1, y: 0, duration: 0.35, stagger: 0.025, ease: "power2.out", overwrite: true });
  }, [quote]);

  const set = (patch: Partial<Quote>) => {
    store.set({ quote: { ...quote, like: null, ...patch } });
    setStatus("");
  };
  const toggle = (id: string) => set({ addons: quote.addons.includes(id) ? quote.addons.filter((a) => a !== id) : [...quote.addons, id] });
  const step = (key: "langs" | "pages", d: number) => set({ [key]: Math.min(key === "langs" ? 5 : 20, Math.max(0, quote[key] + d)) });

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(quoteAsText(quote, cur, stamp.ref));
      setStatus("Copied. Paste it into the project form or a LinkedIn message.");
      track("quote_built", { method: "copy", base: quote.base, total_usd: r.build });
    } catch {
      setStatus("Copying is blocked in this browser. Select the receipt text and copy it instead.");
    }
  };

  // The quote travels to the enquiry form, which opens with it already written in.
  const sendBrief = () => {
    try {
      sessionStorage.setItem(BRIEF_KEY, `${quoteAsText(quote, cur, stamp.ref)}\n\n`);
    } catch {
      // Private browsing: the form simply opens empty.
    }
    track("quote_built", { method: "send", base: quote.base, total_usd: r.build });
  };

  return (
    <section className="pricing paper" id="pricing">
      <header className="sec-head">
        <p className="eyebrow mono" data-reveal="">
          <span>
            <b>Pricing</b> Two fixed prices
          </span>
          <span>Fixed prices are in US dollars</span>
        </p>
        <Split as="h1" className="display" text="Two plans. The rest is _quoted._" />
      </header>

      <div className="plans">
        <article className="plan" data-reveal="">
          <p className="plan__tag mono">
            <span>Plan 01</span>
            <span>One-time</span>
          </p>
          <h2>Landing page</h2>
          <p className="plan__price">$750</p>
          <p className="plan__line">One page, designed and built from scratch around what you sell.</p>
          <ul>
            <li>Custom design, no templates</li>
            <li>Built, launched and handed over</li>
            <li>Fully customisable afterwards</li>
          </ul>
          <button
            type="button"
            className="btn"
            onClick={() => {
              store.set({ quote: { base: "landing", addons: [], langs: 0, pages: 0, rush: false, care: quote.care, like: null } });
              scrollToId("quote");
            }}
          >
            Start from this <Arrow dir="down" />
          </button>
          <a className="plan__go mono" href="/contact?from=plan:landing-page">
            Or start one now →
          </a>
        </article>

        <article className="plan" data-reveal="">
          <p className="plan__tag mono">
            <span>Plan 02</span>
            <span>Per month</span>
          </p>
          <h2>Care plan</h2>
          <p className="plan__price">
            $299<small>/mo</small>
          </p>
          <p className="plan__line">I keep the site running and the leads looked after, so you don’t have to.</p>
          <ul>
            <li>Maintenance and upkeep</li>
            <li>Leads captured and followed up</li>
            <li>A custom admin panel, shaped around how you work</li>
          </ul>
          <button
            type="button"
            className="btn"
            onClick={() => {
              store.set({ quote: { ...quote, care: 12 } });
              scrollToId("quote");
            }}
          >
            Add 12 months <Arrow dir="down" />
          </button>
          <a className="plan__go mono" href="/contact?from=plan:care-plan">
            Or ask about it now →
          </a>
        </article>

        <article className="plan plan--quoted" data-reveal="">
          <p className="plan__tag mono">
            <span>Plan 03</span>
            <span>Per project</span>
          </p>
          <h2>Everything else</h2>
          <p className="plan__price">
            <em>Quoted</em>
          </p>
          <p className="plan__line">Software, SaaS products, AI systems and consultancy are scoped first and quoted on what they need.</p>
          <a className="btn btn--solid" href="#quote">
            Work out a number <Arrow dir="down" />
          </a>
          <a className="plan__go mono" href="/contact?from=plan:quoted">
            Or describe it and get a quote →
          </a>
        </article>
      </div>

      <div className="quote" id="quote">
        <form className="quote__form" onSubmit={(e) => e.preventDefault()} noValidate>
          <header className="quote__head">
            <h2>
              Price <em>the rest.</em>
            </h2>
            <CurrencySwitch />
          </header>
          <p className="quote__note">
            Pick what you need and the receipt adds it up. These numbers are indicative: you get a written scope and a fixed price before any work starts.
          </p>

          <fieldset>
            <legend className="mono">
              <b>1</b> What are we building?
            </legend>
            <div className="opts opts--base">
              {P.bases.map((b) => (
                <label className="opt" key={b.id}>
                  <input type="radio" name="q-base" id={`q-base-${b.id}`} checked={quote.base === b.id} onChange={() => set({ base: b.id })} />
                  <span>
                    <span>
                      {b.name}
                      {b.fixed ? <i className="fx">Fixed</i> : null}
                    </span>
                    <small>{(b.fixed ? "" : "from ") + money(b.price, cur)}</small>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="mono">
              <b>2</b> What goes in it?
            </legend>
            <div className="opts opts--addons">
              {P.addons
                .filter((a) => addonApplies(a.id, quote.base))
                .map((a) => (
                  <label className="opt" key={a.id}>
                    <input type="checkbox" name="q-addon" id={`q-add-${a.id}`} checked={quote.addons.includes(a.id)} onChange={() => toggle(a.id)} />
                    <span>
                      <span>{a.name}</span>
                      <small>+{money(a.price, cur)}</small>
                    </span>
                  </label>
                ))}
            </div>
            <div className="steppers">
              {(
                [
                  ["langs", "Extra languages", "languages"],
                  ["pages", "Extra page layouts", "page layouts"],
                ] as const
              ).map(([key, label, plural]) => (
                <div className="stepper" key={key}>
                  <span id={`q-${key}-label`}>{label}</span>
                  <span className="stepper__ctl">
                    <button type="button" onClick={() => step(key, -1)} aria-label={`Fewer ${plural}`}>
                      −
                    </button>
                    <output id={`q-${key}`} aria-labelledby={`q-${key}-label`}>
                      {quote[key]}
                    </output>
                    <button type="button" onClick={() => step(key, 1)} aria-label={`More ${plural}`}>
                      +
                    </button>
                  </span>
                </div>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="mono">
              <b>3</b> How soon?
            </legend>
            <div className="opts opts--seg">
              <label className="opt">
                <input type="radio" name="q-speed" id="q-speed-std" checked={!quote.rush} onChange={() => set({ rush: false })} />
                <span>
                  <span>Standard</span>
                  <small>in the queue</small>
                </span>
              </label>
              <label className="opt">
                <input type="radio" name="q-speed" id="q-speed-rush" checked={quote.rush} onChange={() => set({ rush: true })} />
                <span>
                  <span>Rush</span>
                  <small>+{Math.round((P.rushMultiplier - 1) * 100)}%, front of the queue</small>
                </span>
              </label>
            </div>
          </fieldset>

          <fieldset>
            <legend className="mono">
              <b>4</b> Care plan after launch?
            </legend>
            <div className="opts opts--seg">
              {P.care.months.map((m) => (
                <label className="opt" key={m}>
                  <input type="radio" name="q-care" id={`q-care-${m}`} checked={quote.care === m} onChange={() => store.set({ quote: { ...quote, care: m } })} />
                  <span>
                    <span>{m ? `${m} months` : "Not now"}</span>
                    <small>{m ? money(m * P.care.perMonth, cur) : "add it later"}</small>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        </form>

        <aside className="receipt" aria-live="polite" aria-label="Your quote">
          <div className="receipt__slot" aria-hidden="true" />
          <div className="receipt__paper" ref={paper}>
            <p className="receipt__brand">Hitarth Desai</p>
            <div className="sub">
              <span>Indicative quote</span>
              <span suppressHydrationWarning>{stamp.ref}</span>
              <span suppressHydrationWarning>{stamp.date}</span>
            </div>
            {quote.like ? (
              <div className="row dim">
                <span>Modelled on</span>
                <span>{quote.like}</span>
              </div>
            ) : null}
            {r.lines.map((l) => (
              <div className="row" key={l.label}>
                <span>{l.label}</span>
                <span>{money(l.usd, cur)}</span>
              </div>
            ))}
            {r.rush ? (
              <div className="row">
                <span>Rush, front of the queue</span>
                <span>+{money(r.rush, cur)}</span>
              </div>
            ) : null}
            <div className="rule" />
            <div className="total">
              <span>{r.fixedOnly ? "Fixed price" : "Build, about"}</span>
              <b>
                <Money usd={r.build} roll />
              </b>
            </div>
            <div className="row dim">
              <span>Timeline</span>
              <span>
                about {r.weeks} week{r.weeks > 1 ? "s" : ""}
              </span>
            </div>
            <p className="cap">How you would pay</p>
            {r.schedule.map((s) => (
              <div className="row" key={s.label}>
                <span>
                  {Math.round(s.share * 100)}% · {s.label}
                </span>
                <span>{money(s.usd, cur)}</span>
              </div>
            ))}
            {quote.care ? (
              <>
                <p className="cap">After launch</p>
                <div className="row">
                  <span>
                    Care plan, {quote.care} × {money(P.care.perMonth, cur)}
                  </span>
                  <span>{money(r.care, cur)}</span>
                </div>
                <div className="row">
                  <span>Build plus {quote.care} months of care</span>
                  <span>{money(r.build + r.care, cur)}</span>
                </div>
              </>
            ) : null}
            <p className="fine">
              The landing page and the care plan are fixed prices. Everything else here is an estimate: you get a written scope and a fixed price before any work starts. Taxes are not included.
              {cur === "inr" ? ` Rupees are shown at ₹${P.inrPerUsd} to the dollar, rounded. Plans are priced in US dollars.` : ""}
            </p>
            <div className="bar" aria-hidden="true" />
          </div>
          <div className="receipt__actions">
            <button type="button" className="btn btn--solid" id="quote-copy" onClick={copy}>
              Copy this quote
            </button>
            <a className="btn" href="/contact?from=quote" onClick={sendBrief} data-cursor="Opens the form">
              Send this quote <Arrow dir="right" />
            </a>
          </div>
          <p className="receipt__status mono" role="status">
            {status}
          </p>
        </aside>
      </div>

      <ol className="process">
        {STEPS.map((s, i) => (
          <li key={s.title} data-reveal="">
            <span className="mono">0{i + 1}</span>
            <h3>{s.title}</h3>
            <p>{s.text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
