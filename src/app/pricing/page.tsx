import type { Metadata } from "next";
import { PlanCards } from "@/components/PlanCards";
import { Smoke } from "@/components/fx/Smoke";
import { PlanDial } from "@/components/PlanDial";
import { ServiceRows } from "@/components/ServiceRows";
import { PROFILE } from "@/content/profile";
import { PLANS } from "@/content/services";
import "@/styles/pages.css";

const DESCRIPTION = "Fixed prices from Hitarth Desai: a custom landing page for $750, and a $299 per month care plan covering maintenance, lead handling and a custom admin panel. Everything else is quoted.";

export const metadata: Metadata = {
  title: "Plans",
  description: DESCRIPTION,
  alternates: { canonical: "/pricing" },
  openGraph: { type: "website", siteName: PROFILE.name, title: `Plans — ${PROFILE.name}`, description: DESCRIPTION, url: "/pricing", images: [{ url: "/opengraph-image.jpg", width: 1200, height: 630 }] },
};

const CARE = [
  { name: "Maintenance", body: "Updates, fixes and small changes are handled for you, so the site keeps working the way it did on launch day." },
  { name: "Lead handling", body: "Every enquiry the site receives is captured in one place and followed up, so none of them goes missing." },
  { name: "Admin panel", body: "A custom admin panel built around your business: your content, your leads and your settings, shaped to how you work and changed when you need it changed." },
];

/** A plan's price as a number, read from the same string the tickets show. */
const amount = (key: string) => Number((PLANS.find((p) => p.key === key)?.price ?? "0").replace(/[^\d.]/g, ""));

export default function PricingPage() {
  return (
    <main id="main" className="pg pg-pricing" data-tone="hi">
      <header className="pg-hero pr-hero has-smoke" data-tone="dark">
        <Smoke />
        <p className="mono kick pg-kick">
          <b>(03) Plans</b>
          <span>Fixed prices, in US dollars</span>
        </p>
        <h1 className="pr-title dx">
          <span data-reveal="words">
            <span className="w">
              <span className="wi">Two</span>
            </span>{" "}
            <span className="w">
              <span className="wi" style={{ "--i": 1 } as React.CSSProperties}>
                plans<i className="dot">.</i>
              </span>
            </span>
          </span>{" "}
          <span data-reveal="words" style={{ "--delay": "140ms" } as React.CSSProperties}>
            <span className="w">
              <span className="wi pr-it" style={{ "--i": 2 } as React.CSSProperties}>
                The rest is{" "}
                <span className="mk">
                  quoted<i className="dot">.</i>
                </span>
              </span>
            </span>
          </span>
        </h1>
        <p className="pr-lede" data-reveal="up">
          A landing page at one fixed price, a monthly plan that looks after the site once it is live, and a quote for anything bigger.
        </p>
      </header>

      <section className="pr-plans" aria-label="The plans">
        <PlanCards full />
      </section>

      <section className="sec sheet pd-sec" id="maths" data-tone="light" aria-labelledby="pd-title">
        <header className="sec-head">
          <p className="mono kick">
            <b>Calculator</b>
            <span>The two fixed prices, added up</span>
          </p>
          <h2 className="sec-title dx" id="pd-title" data-reveal="up">
            Do the <span className="mk">maths<i className="dot">.</i></span>
          </h2>
        </header>
        <PlanDial landing={amount("landing-page")} care={amount("care-plan")} />
      </section>

      <section className="sec sheet" data-tone="dark" aria-labelledby="care-title">
        <header className="sec-head">
          <p className="mono kick">
            <b>Care plan</b>
            <span>$299 per month</span>
          </p>
          <h2 className="sec-title dx" id="care-title" data-reveal="up">
            What the care plan <span className="mk">covers<i className="dot">.</i></span>
          </h2>
        </header>
        <ol className="pr-care">
          {CARE.map((c, i) => (
            <li key={c.name} data-reveal="up" style={{ "--delay": `${i * 90}ms` } as React.CSSProperties}>
              <span className="mono pr-care-n">{String(i + 1).padStart(2, "0")}</span>
              <h3 className="dx">{c.name}</h3>
              <p>{c.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="sec sheet pg-last" data-tone="light" aria-labelledby="quoted-title">
        <header className="sec-head">
          <p className="mono kick">
            <b>Quoted work</b>
            <span>Scoped first, then priced</span>
          </p>
          <h2 className="sec-title dx" id="quoted-title" data-reveal="up">
            Everything <span className="mk">else<i className="dot">.</i></span>
          </h2>
          <a className="btn btn--hi" href="/contact?from=plan%3Acustom" data-track="contact_click" data-track-method="form" data-track-plan="custom" data-reveal="up">
            <span className="roll">
              <span>Ask for a quote</span>
              <span aria-hidden="true">Ask for a quote</span>
            </span>
            <i aria-hidden="true">→</i>
          </a>
        </header>
        <ServiceRows />
      </section>
    </main>
  );
}
