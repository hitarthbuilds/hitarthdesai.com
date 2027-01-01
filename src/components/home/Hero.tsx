import { FitLine } from "@/components/FitLine";
import { Liquid } from "@/components/fx/Liquid";
import { Smoke } from "@/components/fx/Smoke";
import { Depth } from "./Depth";
import { Dive } from "./Dive";

/** The three things on offer, as the index beside the portrait. */
const INDEX = [
  {
    n: "01",
    name: "Websites",
    line: "Designed to convert. Built to be remembered.",
    href: "/services#websites",
  },
  {
    n: "02",
    name: "AI systems",
    line: "Automate. Decide. Scale — intelligently.",
    href: "/services#ai-systems",
  },
  {
    n: "03",
    name: "SaaS products",
    line: "From idea to product. Engineered for growth.",
    href: "/services#saas",
  },
];

/**
 * The cover. The name runs the full width of the page like a masthead; under it the portrait stands
 * in a mounted plate at the centre, with the statement and the way in on its left and an index of
 * what is on offer on its right. On the way in the name climbs letter by letter and the plate is
 * drawn open along a slanted edge; as the cover scrolls away the two words of the name part and the
 * portrait closes in (Depth.tsx). On a phone the same pieces are stacked, the name on two lines.
 */
export function Hero() {
  return (
    <div className="dv">
      <section
        className="cv hero"
        id="home"
        data-tone="dark"
        aria-labelledby="hero-title"
      >
        <Smoke />
        <p className="cv-meta mono">
          <b>Hitarth Desai — AI systems engineer</b>
          <span>Est. MMXXIV — By design, not by chance</span>
        </p>
        <div className="cv-name" aria-hidden="true">
          <FitLine text="Hitarth Desai" className="cv-name-1" />
          <FitLine text="Hitarth" className="cv-name-2" />
          <FitLine text="Desai" className="cv-name-2" />
        </div>
        <div className="cv-body">
          <div className="cv-grid">
            <div className="cv-left">
              <p className="cv-tag mono">
                <i className="cv-dash" aria-hidden="true" />
                Websites / AI systems / SaaS
              </p>
              <div className="cv-say">
                <h1 className="cv-title dx" id="hero-title">
                  <span className="sr-only">
                    Hitarth Desai, AI systems engineer. I don’t chase trends. I
                    build legacies.
                  </span>
                  <span className="cv-l" aria-hidden="true">
                    <span style={{ "--i": 0 } as React.CSSProperties}>
                      I don’t chase
                    </span>
                  </span>
                  <span className="cv-l" aria-hidden="true">
                    <span style={{ "--i": 1 } as React.CSSProperties}>
                      trends<i className="dot">.</i> I build
                    </span>
                  </span>
                  <span className="cv-l cv-l--it" aria-hidden="true">
                    <span style={{ "--i": 2 } as React.CSSProperties}>
                      <em className="it">
                        legacies<i className="dot">.</i>
                      </em>
                    </span>
                  </span>
                </h1>
                <p className="cv-lede">
                  Premium websites. Intelligent AI systems. Scalable SaaS
                  products. Built for founders who think long-term — and refuse
                  to look ordinary.
                </p>
                <div className="cv-cta">
                  <a className="btn btn--hi" href="/work" data-pt-label="Work">
                    <span className="roll">
                      <span>Explore the work</span>
                      <span aria-hidden="true">Explore the work</span>
                    </span>
                    <i aria-hidden="true">→</i>
                  </a>
                  <a
                    className="lnk"
                    href="/contact?from=hero"
                    data-track="contact_click"
                    data-track-method="form"
                    data-pt-label="Contact"
                  >
                    Start a project <i aria-hidden="true">↗</i>
                  </a>
                </div>
              </div>
            </div>
            <figure className="cv-plate plate">
              <span className="cv-pic">
                <picture>
                  <source
                    media="(max-width: 899px)"
                    srcSet="/media/hero-suit-s.webp"
                  />
                  <img
                    className="hero-photo"
                    src="/media/hero-suit.webp"
                    alt="Hitarth Desai in a navy suit and open-collared white shirt, fastening his jacket beside a tall window over a city at dusk."
                    width={1152}
                    height={2048}
                    fetchPriority="high"
                    decoding="async"
                  />
                </picture>
                <Liquid />
              </span>
              <figcaption className="mono">
                <span>
                  <b>Pl. 01</b> Founder &amp; builder
                </span>
                <span>MMXXVI</span>
              </figcaption>
            </figure>
            <div className="cv-right">
              <p className="cv-tag mono">
                Based in India — working worldwide
                <i className="cv-dash" aria-hidden="true" />
              </p>
              <ol className="cv-index" aria-label="Services">
                {INDEX.map((s) => (
                  <li key={s.n}>
                    <a href={s.href} data-pt-label="Services">
                      <span className="cv-index-n mono">{s.n}</span>
                      <b className="dx">
                        {s.name}
                        <i className="dot">.</i>
                      </b>
                      <span className="cv-index-line">{s.line}</span>
                      <i className="cv-index-go" aria-hidden="true">
                        →
                      </i>
                    </a>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
        <Depth />
        <Dive />
        <p className="cv-bar mono">
          <span>© MMXXVI — Hitarth Desai. All rights reserved</span>
          <i aria-hidden="true">· · ·</i>
          <a href="#statement">
            Scroll <i aria-hidden="true">↓</i>
          </a>
        </p>
      </section>
    </div>
  );
}
