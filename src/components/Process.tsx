/** How a project runs, in the order it happens. */
const STEPS = [
  { n: "01", name: "Brief", body: "Tell me what you need and what it has to do, in your own words. The contact form is enough to start." },
  { n: "02", name: "Scope", body: "You get a written scope and a price. The landing page and the care plan are fixed; everything else is quoted before any work starts." },
  { n: "03", name: "Build", body: "Designed and built from scratch by the person you briefed. No templates, no hand-offs." },
  { n: "04", name: "Launch", body: "It goes live on your domain. The care plan keeps it running and looks after the leads it brings in." },
];

/**
 * The four steps from brief to live, with the staircase photograph held beside them while they
 * pass, ending on the button that opens the brief. Used on the home page and under the services.
 */
export function Process({ kick = "Process", tone = "hi", from = "process" }: { kick?: string; tone?: "hi" | "light" | "dark" | "night"; from?: string }) {
  return (
    <section className="sec sheet" id="process" data-tone={tone} aria-labelledby="how-title">
      <header className="sec-head">
        <p className="mono kick">
          <b>{kick}</b>
          <span>From brief to live</span>
        </p>
        <h2 className="sec-title dx" id="how-title" data-reveal="up">
          Four steps<i className="dot">.</i> One{" "}
          <em className="it">
            engineer<i className="dot">.</i>
          </em>
        </h2>
      </header>
      <div className="how">
        <figure className="how-fig plate">
          <span className="how-pic" data-reveal="clip">
            <picture>
              <source media="(max-width: 899px)" srcSet="/media/hero-stair-s.webp" />
              <img src="/media/hero-stair.webp" alt="Hitarth Desai walking down a concrete staircase in a white shirt, one hand on the rail." width={1536} height={1920} loading="lazy" decoding="async" />
            </picture>
          </span>
        </figure>
        <ol className="how-steps" data-lit-list="">
          {STEPS.map((step, i) => (
            <li key={step.n} data-lit-item="" data-reveal="up" style={{ "--delay": `${i * 80}ms` } as React.CSSProperties}>
              <span className="how-n" aria-hidden="true">
                {step.n}
              </span>
              <h3 className="dx">
                {step.name}
                <i className="dot">.</i>
              </h3>
              <p>{step.body}</p>
            </li>
          ))}
        </ol>
        <a className="btn btn--hi how-go" href={`/contact?from=${from}`} data-track="contact_click" data-track-method="form" data-reveal="up">
          <span className="roll">
            <span>Send the brief</span>
            <span aria-hidden="true">Send the brief</span>
          </span>
          <i aria-hidden="true">→</i>
        </a>
      </div>
    </section>
  );
}
