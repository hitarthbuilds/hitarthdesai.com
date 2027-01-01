import type { CSSProperties } from "react";
import type { Metadata } from "next";
import { Money } from "@/site/components/client-bits";
import { Door, Foot } from "@/site/components/Door";
import JsonLd from "@/site/components/JsonLd";
import Ledger from "@/site/components/Ledger";
import { abs, crumbs, graph, webPage } from "@/site/lib/seo";
import { cases } from "@/site/lib/cases";
import { estimate } from "@/site/lib/pricing";
import "../parts/ledger.css";
import "./work.css";

const TITLE = "Client work: nine websites, stores and products";
const DESC =
  "Nine client builds by Hitarth Desai: a booking platform, two online stores, company sites, a SaaS product and one-page sites, each with an indicative price.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESC,
  alternates: { canonical: "/work" },
  openGraph: { type: "website", url: "/work", title: `${TITLE} · Hitarth Desai`, description: DESC },
};

const pad = (n: number) => String(n).padStart(2, "0");

/*
  Work. The page is nine bands, one per client, in that client's colours and type.
  The curtain you arrive through is the same nine bands, so the transition ends by becoming the page.
*/
export default function Work() {
  return (
    <main className="pg pg--work" id="main">
      <h1 className="sr-only">Work: nine client builds</h1>
      <nav className="stripes" aria-label="Nine client builds">
        {cases.map((c) => (
          <a
            key={c.id}
            href={c.href}
            className={`stripe w--${c.id}`}
            style={{ "--s-bg": c.bg, "--s-ink": c.ink, "--s-veil": c.veil } as CSSProperties}
            data-cursor={`Enter ${c.short}`}
          >
            <span className="stripe__no mono">
              {pad(c.no)}
              {c.concept ? <em>Concept</em> : null}
            </span>
            <span className="stripe__name wf">{c.short}</span>
            <span className="stripe__what">
              <b className="mono">{c.type}</b>
              <span className="mono">{c.field}</span>
              <span className="stripe__line">{c.line}</span>
            </span>
            <span className="stripe__shot" aria-hidden="true">
              <img src={c.cover} alt="" width={1440} height={900} loading="lazy" decoding="async" />
            </span>
            <span className="stripe__price mono">
              <Money usd={estimate(c.preset)} />
              <small>indicative</small>
            </span>
            <span className="stripe__go" aria-hidden="true">
              →
            </span>
          </a>
        ))}
      </nav>

      <Ledger />
      <Door from="/work" />
      <Foot />
      <JsonLd
        data={graph(
          {
            ...webPage("/work", TITLE, DESC, "CollectionPage"),
            mainEntity: {
              "@type": "ItemList",
              numberOfItems: cases.length,
              itemListElement: cases.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: `${c.name}: ${c.type}`, description: c.line, url: abs(c.href) })),
            },
          },
          crumbs(["Hitarth Desai", "/"], ["Work"]),
        )}
      />
    </main>
  );
}
