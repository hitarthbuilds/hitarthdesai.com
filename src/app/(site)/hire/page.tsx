import type { Metadata } from "next";
import { Door, Foot } from "@/site/components/Door";
import Faq from "@/site/components/Faq";
import { Detail, SheetTitle } from "@/site/components/hire/HireSheet";
import JsonLd from "@/site/components/JsonLd";
import { Whole } from "@/site/components/ui";
import { cases } from "@/site/lib/cases";
import { costs } from "@/site/lib/cost";
import { HIRE_DESC, HIRE_QA, HIRE_TITLE, hires, STEPS } from "@/site/lib/hire";
import { money } from "@/site/lib/pricing";
import { abs, crumbs, faqPage, graph, webPage } from "@/site/lib/seo";
import { person, pricing } from "@/site/lib/site";
import "./hire.css";

export const metadata: Metadata = {
  title: { absolute: HIRE_TITLE },
  description: HIRE_DESC,
  alternates: { canonical: "/hire" },
  openGraph: { type: "website", url: "/hire", title: HIRE_TITLE, description: HIRE_DESC },
};

const two = (n: number) => String(n).padStart(2, "0");
const landing = pricing.bases.find((b) => b.id === "landing")!;

const FACTS: [string, string][] = [
  ["Role", "AI systems engineer and web developer"],
  ["Based in", "Surat, Gujarat, India"],
  ["Works with", "Teams anywhere, remotely"],
  ["Engagement", "A scoped project, or a few days a week"],
  ["Starts at", `${money(landing.price)} for a landing page (fixed)`],
  ["Who does the work", "The person you brief"],
];

/* The index sheet: every role that can be hired, and what each thing costs. */
export default function HireIndex() {
  return (
    <main className="pg pg--hire" id="main">
      <header className="hi-hero">
        <p className="hi-strip mono">
          <span>Hire · Index sheet</span>
          <span>Scale 1 : 1</span>
          <span>Drawn by H. Desai · {person.city}</span>
        </p>
        <SheetTitle thin="Hire" solid="Hitarth Desai." />
        <p className="hi-span mono">
          <i aria-hidden="true" />
          <span>one engineer · {two(hires.length)} sheets</span>
          <i aria-hidden="true" />
        </p>
        <div className="hi-hero__row">
          <div className="hi-lede">
            <p>One engineer who designs it, builds it and answers for it. I take on AI systems, websites and web apps, SaaS products and online stores, for teams anywhere.</p>
            <p>Pick the role you are hiring for. Each sheet says what you get, what has been built, what it costs and how it starts. You get a written scope and a fixed price before any work starts.</p>
            <p className="hi-actions">
              <a className="btn btn--solid btn--xl" href="/contact?from=hire" data-cursor="Opens the form">
                Start a project <span className="arr">→</span>
              </a>
              <a className="btn btn--xl" href="#sheets">
                The {hires.length} sheets <span className="arr">↓</span>
              </a>
            </p>
          </div>
          <dl className="hi-block" aria-label="At a glance">
            {FACTS.map(([k, v]) => (
              <div key={k}>
                <dt className="mono">{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </header>

      <Detail letter="A" kind="Detail A · Drawing index" title="Who are you hiring?" id="sheets">
        <ol className="hi-index">
          {hires.map((h, i) => (
            <li key={h.slug} data-reveal="">
              <a href={`/hire/${h.slug}`} data-cursor="Open the sheet">
                <span className="mono">Sheet {two(i + 1)}</span>
                <b>
                  <Whole text={h.label} />
                </b>
                <span className="hi-index__span">{h.span}</span>
                <span className="mono hi-index__from">
                  {h.service.from === landing.price ? `From ${money(h.service.from)}, fixed` : `From about ${money(h.service.from)}`} <i aria-hidden="true">→</i>
                </span>
              </a>
            </li>
          ))}
        </ol>
      </Detail>

      <Detail letter="B" kind="Detail B · Schedule of prices" title="What does it cost?" id="costs">
        <p className="hi-sec__text" data-reveal="">
          Four questions people ask before they write, each answered with a figure, what moves it, and a real build worked out line by line.
        </p>
        <ol className="hi-index hi-index--cost">
          {costs.map((c, i) => (
            <li key={c.slug} data-reveal="">
              <a href={`/cost/${c.slug}`} data-cursor="Open the guide">
                <span className="mono">Guide {two(i + 1)}</span>
                <b>
                  <Whole text={c.h1} />
                </b>
                <span className="hi-index__span">{c.lcd.under}</span>
                <span className="mono hi-index__from">
                  {c.lcd.over.startsWith("Fixed") ? `From ${money(c.lcd.usd)}, fixed` : `From about ${money(c.lcd.usd)}`} <i aria-hidden="true">→</i>
                </span>
              </a>
            </li>
          ))}
        </ol>
      </Detail>

      <Detail letter="C" kind="Detail C · Sequence" title="How it starts." id="how">
        <ol className="hi-steps">
          {STEPS.map((s, i) => (
            <li key={s.name} data-reveal="">
              <span className="mono">Step {two(i + 1)}</span>
              <h3>{s.name}</h3>
              <p>{s.text}</p>
            </li>
          ))}
        </ol>
      </Detail>

      <Detail letter="D" kind="Detail D · Evidence" title="Nine builds to check first." id="proof">
        <ul className="hi-nine">
          {cases.map((c) => (
            <li key={c.id} data-reveal="">
              <a href={c.href} data-cursor={`Enter ${c.short}`}>
                <span className="mono">{two(c.no)}</span>
                <b>{c.name}</b>
                <span>
                  {c.type}
                  {c.concept && !/concept/i.test(c.type) ? " (concept)" : ""}
                </span>
              </a>
            </li>
          ))}
        </ul>
      </Detail>

      <Faq title="Asked before hiring." list={HIRE_QA} />

      <a className="hi-cta" href="/contact?from=hire" data-cursor="Opens the form">
        <span className="mono">Next step · Step 01, the brief</span>
        <b>
          Send a few lines <i aria-hidden="true">→</i>
        </b>
        <span>You get a written scope and a fixed price before any work starts.</span>
      </a>

      <Door to="/contact" />
      <Foot />
      <JsonLd
        data={graph(
          webPage("/hire", HIRE_TITLE, HIRE_DESC, "CollectionPage"),
          {
            "@type": "ItemList",
            name: "Roles Hitarth Desai can be hired for",
            itemListElement: hires.map((h, i) => ({ "@type": "ListItem", position: i + 1, name: h.label, url: abs(`/hire/${h.slug}`) })),
          },
          faqPage("/hire", HIRE_QA),
          crumbs(["Hitarth Desai", "/"], ["Hire"]),
        )}
      />
    </main>
  );
}
