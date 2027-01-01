import { Liquid } from "@/components/fx/Liquid";
import { Smoke } from "@/components/fx/Smoke";
import { CreedSeq } from "./CreedSeq";
import { Depth } from "./Depth";

const LINES = [
  { text: "Never" },
  { text: "beg", stop: true },
  { text: "Never" },
  { text: "explain", stop: true },
];

/**
 * The second chapter, on ink: the creed in heavy capitals with red full stops, a quoted line, a
 * short paragraph and the two ways on, with the chalk photograph standing the full height of the
 * right side and fading into the black. On a desktop it is preceded by its own title sequence
 * (CreedSeq.tsx), and smoke drifts behind it (fx/Smoke.tsx).
 */
export function Creed() {
  return (
    <div className="cq">
      <section
        className="ch creed"
        id="creed"
        data-tone="dark"
        aria-labelledby="creed-title"
      >
        <Smoke />
        <div className="ch-body">
          <div className="ch-main">
            <p className="ch-meta mono">
              <i className="ch-dash" aria-hidden="true" />
              <b>Websites · AI systems · SaaS</b>
              <span>Legacy is built, not begged for.</span>
            </p>
            <h2 className="ch-title dx" id="creed-title" data-reveal="words">
              <span className="sr-only">Never beg. Never explain.</span>
              {LINES.map((l, i) => (
                <span key={i} className="ch-line w" aria-hidden="true">
                  <span
                    className="wi"
                    style={{ "--i": i } as React.CSSProperties}
                  >
                    {l.text}
                    {l.stop && <i className="dot">.</i>}
                  </span>
                </span>
              ))}
            </h2>
            <div className="ch-say">
              <p className="ch-quote serif">
                “I don’t chase attention. I build assets.”
              </p>
              <p className="ch-lede">
                Websites. AI systems. SaaS products. Engineered for those who
                cannot afford to look average — and will not explain why.
              </p>
              <div className="ch-cta">
                <a
                  className="btn btn--hi"
                  href="/contact?from=creed"
                  data-track="contact_click"
                  data-track-method="form"
                  data-pt-label="Contact"
                >
                  <span className="roll">
                    <span>Start a project</span>
                    <span aria-hidden="true">Start a project</span>
                  </span>
                  <i aria-hidden="true">→</i>
                </a>
                <a className="lnk" href="/services" data-pt-label="Services">
                  Explore services <i aria-hidden="true">↗</i>
                </a>
              </div>
            </div>
            <p className="ch-foot mono">
              <b>
                01 <i className="ch-dash" aria-hidden="true" />
              </b>
              <span>Design / Build / Scale</span>
              <span className="ch-foot-far">
                Est. MMXXIV — By execution only
              </span>
            </p>
          </div>
          <figure className="ch-fig">
            <img
              src="/media/portraits/lifting-chalk.webp"
              width={1440}
              height={960}
              alt="Hitarth chalking his hands in a gym, light falling through the dust."
              loading="lazy"
              decoding="async"
            />
            <Liquid />
          </figure>
          <Depth />
          <p className="ch-side mono" aria-hidden="true">
            <span>Build the legacy. Ship the future.</span>
          </p>
        </div>
        <CreedSeq />
      </section>
    </div>
  );
}
