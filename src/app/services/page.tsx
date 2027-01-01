import { Process } from "@/components/Process";
import { Smoke } from "@/components/fx/Smoke";
import type { Metadata } from "next";
import { FitLine } from "@/components/FitLine";
import { PlanCards } from "@/components/PlanCards";
import { PROFILE } from "@/content/profile";
import { SERVICES } from "@/content/services";
import "@/styles/pages.css";

const DESCRIPTION = "Websites, software, SaaS products, AI systems and consultancy by Hitarth Desai. Fully custom, remote, worldwide.";

export const metadata: Metadata = {
  title: "Services",
  description: DESCRIPTION,
  alternates: { canonical: "/services" },
  openGraph: { type: "website", siteName: PROFILE.name, title: `Services — ${PROFILE.name}`, description: DESCRIPTION, url: "/services", images: [{ url: "/opengraph-image.jpg", width: 1200, height: 630 }] },
};

const pad = (n: number) => String(n).padStart(2, "0");
/** Each service is a card on its own ground, so they never read as one long list. */
const GROUNDS = ["dark", "light", "hi", "night", "light", "dark"] as const;

export default function ServicesPage() {
  return (
    <main id="main" className="pg pg-services" data-tone="light">
      <header className="pg-hero sv-hero has-smoke" data-tone="dark">
        <Smoke />
        <p className="mono kick pg-kick">
          <b>(01) Services</b>
          <span>Remote · worldwide</span>
        </p>
        <h1 className="pg-fit">
          <FitLine text="Services" />
        </h1>
        <div className="pg-intro">
          <p className="pg-lede">
            Websites, software, SaaS products and AI systems, built from scratch, and a second opinion when you need one. <span className="mk">One engineer</span>, from the first sketch to production.
          </p>
          <nav className="pg-strip" aria-label="Services on this page">
            {SERVICES.map((s, i) => (
              <a key={s.key} href={`#${s.key}`} data-reveal="up" style={{ "--delay": `${i * 70}ms` } as React.CSSProperties}>
                <span className="pg-strip-pic">
                  <img src={s.image} alt="" width={1280} height={1600} decoding="async" />
                </span>
                <span className="mono">
                  <b>{pad(i + 1)}</b> {s.name}
                </span>
              </a>
            ))}
          </nav>
        </div>
      </header>

      <div className="sx">
        {SERVICES.map((s, i) => (
          <section key={s.key} className="sx-card" id={s.key} data-tone={GROUNDS[i % GROUNDS.length]} aria-labelledby={`sx-${s.key}`}>
            <div className="sx-copy">
              <div className="sx-top">
                <p className="mono sx-n">
                  <b>{pad(i + 1)}</b> / {pad(SERVICES.length)}
                </p>
                <h2 className="sx-name dx" id={`sx-${s.key}`}>
                  {s.name}
                </h2>
                <p className="sx-line it">{s.line}</p>
              </div>
              <span className="sx-ghost dx" aria-hidden="true">
                {pad(i + 1)}
              </span>
              <div className="sx-more">
                <div className="sx-say">
                  <p className="sx-text">{s.body}</p>
                  <a className="btn btn--hi" href={`/contact?from=${encodeURIComponent(`service:${s.key}`)}`} data-track="contact_click" data-track-method="form">
                    <span className="roll">
                      <span>Ask about this</span>
                      <span aria-hidden="true">Ask about this</span>
                    </span>
                    <i aria-hidden="true">→</i>
                  </a>
                </div>
                <ul className="sx-points">
                  {s.points.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              </div>
            </div>
            <figure className="sx-fig plate">
              <img src={s.image} alt={s.alt} width={1280} height={1600} loading={i === 0 ? "eager" : "lazy"} decoding="async" />
            </figure>
          </section>
        ))}
      </div>

      <Process kick="How it runs" tone="night" from="services" />

      <section className="sec sheet pg-last" data-tone="hi" aria-labelledby="svp-title">
        <header className="sec-head">
          <p className="mono kick">
            <b>What it costs</b>
            <span>Fixed prices, in US dollars</span>
          </p>
          <h2 className="sec-title dx" id="svp-title" data-reveal="up">
            Two plans<i className="dot">.</i> The rest is <span className="mk">quoted<i className="dot">.</i></span>
          </h2>
          <a className="btn" href="/pricing" data-reveal="up">
            <span className="roll">
              <span>See the plans</span>
              <span aria-hidden="true">See the plans</span>
            </span>
            <i aria-hidden="true">→</i>
          </a>
        </header>
        <PlanCards />
      </section>
    </main>
  );
}
