import { Depth } from "./Depth";

const LINES = [
  { text: "I don’t chase" },
  { text: "trends", stop: true },
  { text: "I build", inset: true },
  { text: "legacies", stop: true },
];

const STRIP = [
  { n: "01", name: "Websites", line: "Designed to convert. Built to be remembered.", href: "/services#websites" },
  { n: "02", name: "AI systems", line: "Automate. Decide. Scale — intelligently.", href: "/services#ai-systems" },
  { n: "03", name: "SaaS products", line: "From idea to product. Engineered for growth.", href: "/services#saas" },
];

/**
 * The opening screen: the headline in heavy capitals with red full stops, a quoted line in the
 * serif, a short paragraph and the two ways on; the staircase photograph stands the full height of
 * the right side and fades into the paper. Under it, a black strip names three of the services,
 * and a thin bar closes the screen. Each headline line rises out of its own mask once the page is
 * ready; nothing moves after that.
 */
export function Hero() {
  return (
    <section className="ch hero" id="home" data-tone="light" aria-labelledby="hero-title">
      <div className="ch-body">
        <div className="ch-main">
          <p className="ch-meta mono">
            <i className="ch-dash" aria-hidden="true" />
            <b>Hitarth Desai — AI systems engineer</b>
            <span>Est. MMXXIV — By design, not by chance</span>
          </p>
          <h1 className="ch-title dx" id="hero-title">
            <span className="sr-only">Hitarth Desai, AI systems engineer. I don’t chase trends. I build legacies.</span>
            {LINES.map((l, i) => (
              <span key={l.text} className={`ch-line${l.inset ? " ch-line--in" : ""}`} aria-hidden="true">
                <span style={{ "--i": i } as React.CSSProperties}>
                  {l.text}
                  {l.stop && <i className="dot">.</i>}
                </span>
              </span>
            ))}
          </h1>
          <div className="ch-say">
            <p className="ch-quote serif">“We build websites, AI systems &amp; SaaS — designed to outlast the noise.”</p>
            <p className="ch-lede">Premium websites. Intelligent AI systems. Scalable SaaS products. Built for founders who think long-term — and refuse to look ordinary.</p>
            <div className="ch-cta">
              <a className="btn btn--hi" href="/work" data-pt-label="Work">
                <span className="roll">
                  <span>Explore the work</span>
                  <span aria-hidden="true">Explore the work</span>
                </span>
                <i aria-hidden="true">→</i>
              </a>
              <a className="lnk" href="/services" data-pt-label="Services">
                View selected systems <i aria-hidden="true">↗</i>
              </a>
            </div>
          </div>
          <p className="ch-foot mono">
            <b>
              01 <i className="ch-dash" aria-hidden="true" />
            </b>
            <span>Websites / AI systems / SaaS</span>
          </p>
        </div>
        <figure className="ch-fig">
          <picture>
            <source media="(max-width: 899px)" srcSet="/media/hero-suit-s.webp" />
            <img src="/media/hero-suit.webp" alt="Hitarth Desai in a navy suit and open-collared white shirt, fastening his jacket beside a tall window over a city at dusk." width={1152} height={2048} fetchPriority="high" decoding="async" />
          </picture>
        </figure>
        <Depth />
        <p className="ch-note mono" aria-hidden="true">
          <b>01</b>
          <span>Founder &amp; builder</span>
          <span>Based in India — working worldwide</span>
        </p>
        <p className="ch-side mono" aria-hidden="true">
          <span>Legacy is built, not born</span>
        </p>
      </div>
      <ol className="ch-strip" data-tone="dark" aria-label="Services">
        {STRIP.map((s) => (
          <li key={s.n}>
            <a href={s.href} data-pt-label="Services">
              <span className="ch-strip-n">{s.n}</span>
              <b className="dx">
                {s.name}
                <i className="dot">.</i>
              </b>
              <span className="ch-strip-line">{s.line}</span>
            </a>
          </li>
        ))}
      </ol>
      <p className="ch-bar mono">
        <span>© MMXXVI — Hitarth Desai. All rights reserved</span>
        <i aria-hidden="true">· · ·</i>
        <a href="#statement">
          Scroll <i aria-hidden="true">↓</i>
        </a>
      </p>
    </section>
  );
}
