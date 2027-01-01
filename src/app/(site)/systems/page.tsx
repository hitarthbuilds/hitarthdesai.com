import type { CSSProperties } from "react";
import type { Metadata } from "next";
import { Door, Foot } from "@/site/components/Door";
import ExtractDemo from "@/site/components/ExtractDemo";
import Faq from "@/site/components/Faq";
import JsonLd from "@/site/components/JsonLd";
import { Ext } from "@/site/components/ui";
import { SYSTEMS_QA } from "@/site/lib/answers";
import { crumbs, faqPage, graph, ID, webPage } from "@/site/lib/seo";
import { systems } from "@/site/lib/site";
import "../parts/demo.css";
import "./systems.css";

const TITLE = "AI systems: LLM extraction, evaluation and open-source tools";
const DESC =
  "The AI layer Hitarth Desai builds: document processing, structured LLM extraction, confidence scoring and evaluation, plus four open-source tools.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESC,
  alternates: { canonical: "/systems" },
  openGraph: { type: "website", url: "/systems", title: `${TITLE} · Hitarth Desai`, description: DESC },
};

const BOOT = [
  ["0.000", "boot hitarth/systems"],
  ["0.014", "mount pdf ingestion ............ ok"],
  ["0.029", "load adapters .................. ok"],
  ["0.047", "confidence scoring ............. ok"],
  ["0.063", "review workflows ............... ok"],
  ["0.081", "ready. nothing here has a hero image."],
];

/* Systems. A terminal: the part of the work that has no screenshot, so the page does not pretend to have one. */
export default function Systems() {
  return (
    <main className="pg pg--sys" id="main">
      <header className="sy-hero">
        <p className="sy-boot" aria-hidden="true">
          {BOOT.map(([t, line], i) => (
            <span key={t} style={{ "--i": i } as CSSProperties}>
              <i>[ {t}]</i> {line}
            </span>
          ))}
        </p>
        <h1 className="sy-title">
          <span className="sy-prompt" aria-hidden="true">
            &gt;
          </span>{" "}
          the part nobody screenshots.
          <i className="sy-caret" aria-hidden="true" />
        </h1>
        <p className="sy-lede" data-reveal="">
          I build the layer that makes LLMs reliable in production. From models that demo well to systems that survive real traffic.
        </p>
      </header>

      <section className="sy-cols">
        <article data-reveal="">
          <p className="sy-cmd">$ cat 01-infradock-ai.md</p>
          <h2>InfraDock AI</h2>
          <p>
            I build document-processing infrastructure: PDF ingestion, adapters, confidence scoring and review workflows. The hard part is making an extraction reliable enough for the system that
            consumes it.
          </p>
        </article>
        <article data-reveal="">
          <p className="sy-cmd">$ cat 02-tools-i-reach-for.md</p>
          <h2>Tools I reach for</h2>
          <p>
            Python, SQL and PostgreSQL for data services. FastAPI, Docker and async workers for production pipelines. Structured outputs, evaluation harnesses and observability keep failures
            visible.
          </p>
        </article>
      </section>

      <section className="sy-demo" aria-label="A sketch of confident-extract">
        <p className="sy-cmd" data-reveal="">
          $ python -m confident_extract --demo <span># a browser sketch of the idea, not the library itself</span>
        </p>
        <ExtractDemo />
      </section>

      <section className="sy-ls" aria-label="Open-source tools">
        <p className="sy-cmd" data-reveal="">
          $ ls -l ~/open-source
        </p>
        <p className="sy-total" data-reveal="">
          total {systems.length}
        </p>
        <ol>
          {systems.map((s, i) => (
            <li key={s.id} data-reveal="">
              <Ext href={s.href} className="sy-row" cursor={`Open on ${s.cta}`}>
                <span className="sy-row__perm" aria-hidden="true">
                  drwxr-xr-x
                </span>
                <span className="sy-row__no">0{i + 1}</span>
                <span className="sy-row__name">{s.name}/</span>
                <span className="sy-row__line">
                  <b>{s.field}.</b> {s.line}
                </span>
                <span className="sy-row__tools">{s.tools.join(" · ")}</span>
                <span className="sy-row__go">{s.cta} ↗</span>
              </Ext>
            </li>
          ))}
        </ol>
        <p className="sy-cmd sy-cmd--idle" aria-hidden="true">
          $ <i className="sy-caret" />
        </p>
      </section>

      <a className="sy-hire" href="/contact?from=service:ai-systems" data-cursor="Start a project">
        <span className="sy-cmd">$ ./hire --for &quot;an AI system that has to be right&quot;</span>
        <b>
          Need this layer in your product? <i aria-hidden="true">→</i>
        </b>
        <span>AI systems and AI features are scoped first and quoted. Send a few lines.</span>
      </a>

      <p className="sy-more" data-reveal="">
        <span className="sy-cmd">$ ls ~/before-you-write</span>
        <a href="/hire/ai-engineer">hire-an-ai-engineer</a>
        <a href="/cost/ai-agent">what-an-ai-agent-costs</a>
      </p>

      <Faq title="what people ask first." list={SYSTEMS_QA} />
      <Door from="/systems" />
      <Foot />
      <JsonLd
        data={graph(
          webPage("/systems", TITLE, DESC),
          {
            "@type": "ItemList",
            name: "Open-source AI tools by Hitarth Desai",
            itemListElement: systems.map((s, i) => ({
              "@type": "ListItem",
              position: i + 1,
              item: { "@type": "SoftwareSourceCode", name: s.name, description: s.line, codeRepository: s.href, keywords: s.tools.join(", "), author: { "@id": ID.person } },
            })),
          },
          faqPage("/systems", SYSTEMS_QA),
          crumbs(["Hitarth Desai", "/"], ["Systems"]),
        )}
      />
    </main>
  );
}
