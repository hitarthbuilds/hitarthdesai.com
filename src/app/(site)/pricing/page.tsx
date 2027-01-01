import type { Metadata } from "next";
import { Door, Foot } from "@/site/components/Door";
import Faq from "@/site/components/Faq";
import JsonLd from "@/site/components/JsonLd";
import { Whole } from "@/site/components/ui";
import Pricing from "@/site/components/Pricing";
import { PRICING_QA } from "@/site/lib/answers";
import { costs } from "@/site/lib/cost";
import { money } from "@/site/lib/pricing";
import { crumbs, faqPage, graph, OFFERS, PRACTICE, webPage } from "@/site/lib/seo";
import "../parts/quote.css";
import "./pricing.css";

const TITLE = "Pricing: landing page $750, care plan $299 a month";
const DESC = "A landing page by Hitarth Desai is a fixed $750; the care plan is $299 a month. Everything else is quoted: build an indicative number and send it as a brief.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESC,
  alternates: { canonical: "/pricing" },
  openGraph: { type: "website", url: "/pricing", title: `${TITLE} · Hitarth Desai`, description: DESC },
};

/* Pricing. Banknote green and cream paper: two fixed prices printed as tickets, then a till that adds up the rest. */
export default function PricingPage() {
  return (
    <main className="pg pg--price" id="main">
      <div className="pr-note" aria-hidden="true">
        <span className="mono">No. 000750</span>
        <i />
        <span className="mono">No. 000299</span>
      </div>
      <Pricing />
      <nav className="pr-guides" aria-labelledby="guides-t">
        <p className="mono" id="guides-t" data-reveal="">
          <b>Cost guides</b>
          <span>Four questions, each worked out line by line</span>
        </p>
        <ul>
          {costs.map((c) => (
            <li key={c.slug} data-reveal="">
              <a href={`/cost/${c.slug}`} data-cursor="Open the guide">
                <span>
                  <Whole text={c.h1} />
                </span>
                <b className="mono">{c.lcd.over.startsWith("Fixed") ? `${money(c.lcd.usd)}, fixed` : `from about ${money(c.lcd.usd)}`}</b>
                <i aria-hidden="true">→</i>
              </a>
            </li>
          ))}
        </ul>
        <p className="pr-guides__hire" data-reveal="">
          Hiring for a role instead of a project? <a href="/hire">See who you can hire →</a>
        </p>
      </nav>
      <Faq title="Before you ask for a quote." list={PRICING_QA} />
      <Door from="/pricing" />
      <Foot />
      <JsonLd data={graph(webPage("/pricing", TITLE, DESC), { ...PRACTICE, hasOfferCatalog: OFFERS }, faqPage("/pricing", PRICING_QA), crumbs(["Hitarth Desai", "/"], ["Pricing"]))} />
    </main>
  );
}
