import { COVER_ALT } from "@/content/covers";
import type { Metadata } from "next";
import { Clock } from "@/components/Clock";
import { Liquid } from "@/components/fx/Liquid";
import { Smoke } from "@/components/fx/Smoke";
import { PROFILE } from "@/content/profile";
import "@/styles/pages.css";

const DESCRIPTION = "About Hitarth Desai: AI systems engineer at InfraDock AI in Surat, India. Document extraction, data infrastructure, client software, and, off the clock, powerlifting and metal guitar.";

export const metadata: Metadata = {
  title: "About",
  description: DESCRIPTION,
  alternates: { canonical: "/about" },
  openGraph: { type: "profile", siteName: PROFILE.name, title: `About — ${PROFILE.name}`, description: DESCRIPTION, url: "/about", images: [{ url: "/opengraph-image.jpg", width: 1200, height: 630 }] },
};

const PRACTICE = [
  { name: "InfraDock AI", body: "I build document-processing infrastructure: PDF ingestion, adapters, confidence scoring and review workflows. The hard part is making an extraction reliable enough for the system that consumes it." },
  { name: "Tools I reach for", body: "Python, SQL and PostgreSQL for data services. FastAPI, Docker and async workers for production pipelines. Structured outputs, evaluation harnesses and observability keep failures visible." },
  { name: "Background", body: "Based in Surat, Gujarat. B.E. in Computer Engineering, class of 2026, Gujarat Technological University. Previously a two-term AI/ML lead at GDSC Surat." },
];

const STILLS = [
  { src: "/media/notes/constrained-decoding-vs-post-hoc-validation-llm-extraction.webp", alt: COVER_ALT["constrained-decoding-vs-post-hoc-validation-llm-extraction"], caption: "Schema as a stencil", tag: "Structured outputs" },
  { src: "/media/notes/dead-letter-queues-llm-extraction-pipelines.webp", alt: COVER_ALT["dead-letter-queues-llm-extraction-pipelines"], caption: "The record set aside", tag: "Dead-letter queues" },
  { src: "/media/specimens/confident-extract.webp", alt: COVER_ALT["confident-extract"], caption: "Lifted out to fit", tag: "Extraction" },
  { src: "/media/notes/signed-edge-relay-seerflow.webp", alt: COVER_ALT["signed-edge-relay-seerflow"], caption: "Two services, meshed", tag: "Systems" },
  { src: "/media/field/guitar-bridge.webp", alt: "Six guitar strings crossing the saddles of a dark electric guitar bridge.", caption: "Schecter Demon-6 FR", tag: "Guitar" },
  { src: "/media/field/barbell-chalk.webp", alt: "A chalk-dusted steel barbell with a diamond knurl.", caption: "Knurl and chalk", tag: "Powerlifting" },
  { src: "/media/field/worn-guitar-picks.webp", alt: "Two overlapping worn guitar picks on textured paper.", caption: "Worn picks", tag: "Rehearsal" },
  { src: "/media/field/print-studio.webp", alt: "A metal monogram block beside an ivory card embossed with a lowercase h.", caption: "The h, in proof", tag: "Identity" },
];

const HOURS = [
  {
    key: "guitar",
    label: "Guitar",
    title: "Metal in drop A.",
    body: "I play metal and hard rock on a Schecter Demon-6 FR. Opeth and Lorna Shore are two of my favorites.",
    src: "/media/portraits/soundcheck.webp",
    alt: "Hitarth laughing during soundcheck, standing with his electric guitar.",
  },
  {
    key: "lifting",
    label: "Powerlifting",
    title: "Under the bar.",
    body: "I’ve won gold internationally in powerlifting, a sport built around the squat, bench press, and deadlift.",
    src: "/media/portraits/lifting-chalk.webp",
    alt: "Hitarth in profile, concentrating as he rubs chalk into his hands.",
  },
];

const pad = (n: number) => String(n).padStart(2, "0");

export default function AboutPage() {
  return (
    <main id="main" className="pg pg-about" data-tone="light">
      <header className="ab-hero has-smoke" data-tone="dark">
        <Smoke />
        <div className="ab-copy">
          <p className="mono kick pg-kick">
            <b>(04) About</b>
            <span>
              Surat, India · <Clock />
            </span>
          </p>
          <h1 className="ab-title dx" data-reveal="up">
            Engineer by trade<i className="dot">.</i> <span className="mk">Lifter and guitarist</span> after hours<i className="dot">.</i>
          </h1>
          <div className="ab-say" data-reveal="up" style={{ "--delay": "120ms" } as React.CSSProperties}>
            <p className="ab-lede">I build the infrastructure that turns messy documents into data people can use. At InfraDock AI, that means extraction, validation and a path for human review.</p>
            <div className="ab-cta">
              <a className="btn btn--hi" href="/contact?from=about" data-track="contact_click" data-track-method="form">
                <span className="roll">
                  <span>Start a project</span>
                  <span aria-hidden="true">Start a project</span>
                </span>
                <i aria-hidden="true">→</i>
              </a>
              <a className="btn" href={PROFILE.resume} download="Hitarth-Desai-Resume.pdf">
                <span className="roll">
                  <span>Résumé (PDF)</span>
                  <span aria-hidden="true">Résumé (PDF)</span>
                </span>
                <i aria-hidden="true">↓</i>
              </a>
            </div>
          </div>
        </div>
        <figure className="ab-portrait plate">
          <img src="/media/portraits/stairwell.webp" alt="Hitarth on a concrete staircase in a white shirt, one hand on the rail." width={1024} height={1280} decoding="async" />
          <Liquid />
          <figcaption className="mono">
            <span>Hitarth Desai</span>
            <span>AI systems engineer</span>
          </figcaption>
        </figure>
      </header>

      <section className="sec sheet" data-tone="dark" aria-labelledby="ab-practice">
        <header className="sec-head">
          <p className="mono kick">
            <b>Practice</b>
            <span>What the days are made of</span>
          </p>
          <h2 className="sec-title dx" id="ab-practice" data-reveal="up">
            Behind the <span className="mk">model<i className="dot">.</i></span>
          </h2>
        </header>
        <ol className="ab-rows">
          {PRACTICE.map((p, i) => (
            <li key={p.name} data-reveal="up">
              <span className="mono">{pad(i + 1)}</span>
              <h3 className="dx">{p.name}</h3>
              <p>{p.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="sec sheet ab-quote" data-tone="hi" aria-label="From the field notes">
        <blockquote className="dx" data-reveal="up">“A validation failure is not an exception to hide. It is a record your system does not yet know how to trust.”</blockquote>
        <p className="mono" data-reveal="up">
          <span>Field notes · Dead-letter queues</span>
          <a href="/blog/dead-letter-queues-llm-extraction-pipelines" data-pt-label="Field note">
            Read the note →
          </a>
        </p>
      </section>

      <section className="sec sheet" data-tone="light" aria-labelledby="ab-stills">
        <header className="sec-head">
          <p className="mono kick">
            <b>Stills</b>
            <span>{pad(STILLS.length)} frames</span>
          </p>
          <h2 className="sec-title dx" id="ab-stills" data-reveal="up">
            Work and <span className="mk">what surrounds it<i className="dot">.</i></span>
          </h2>
        </header>
        <ul className="ab-stills">
          {STILLS.map((s, i) => (
            <li key={s.src} data-reveal="up" style={{ "--delay": `${(i % 4) * 70}ms` } as React.CSSProperties}>
              <figure>
                <img src={s.src} alt={s.alt} width={960} height={640} loading="lazy" decoding="async" />
                <figcaption>
                  <span>{s.caption}</span>
                  <span className="mono">{s.tag}</span>
                </figcaption>
              </figure>
            </li>
          ))}
        </ul>
      </section>

      <section className="sec sheet pg-last" data-tone="night" aria-labelledby="ab-hours">
        <header className="sec-head">
          <p className="mono kick">
            <b>Off the clock</b>
            <span>Loud, then heavy</span>
          </p>
          <h2 className="sec-title dx" id="ab-hours" data-reveal="up">
            After <span className="mk">hours<i className="dot">.</i></span>
          </h2>
        </header>
        <div className="ab-hours">
          {HOURS.map((h, i) => (
            <article key={h.key} data-reveal="up" style={{ "--delay": `${i * 110}ms` } as React.CSSProperties}>
              <img src={h.src} alt={h.alt} width={1440} height={960} loading="lazy" decoding="async" />
              <p className="mono">
                <b>{pad(i + 1)}</b> {h.label}
              </p>
              <h3 className="dx">{h.title}</h3>
              <p className="ab-hours-body">{h.body}</p>
            </article>
          ))}
        </div>
        <blockquote className="ab-overload serif" data-reveal="up">
          “The discipline of progressive overload turns out to map surprisingly well onto debugging distributed systems.”
        </blockquote>
      </section>
    </main>
  );
}
