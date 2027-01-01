import type { Metadata } from "next";
import { Door, Foot } from "@/site/components/Door";
import Faq from "@/site/components/Faq";
import JsonLd from "@/site/components/JsonLd";
import { ABOUT_QA } from "@/site/lib/answers";
import { crumbs, faqPage, graph, ID, webPage } from "@/site/lib/seo";
import { person } from "@/site/lib/site";
import "./about.css";

const TITLE = "About Hitarth Desai, AI systems engineer in Surat, India";
const DESC =
  "Hitarth Desai is an AI systems engineer in Surat, India. He builds document-processing infrastructure at InfraDock AI, and websites and software for clients.";

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESC,
  alternates: { canonical: "/about" },
  openGraph: { type: "profile", url: "/about", title: TITLE, description: DESC, firstName: "Hitarth", lastName: "Desai", username: "hitarthbuilds" },
};

const FACTS = [
  ["Based in", "Surat, Gujarat"],
  ["Degree", "B.E. Computer Engineering, class of 2026, Gujarat Technological University"],
  ["Before", "Two terms as AI/ML lead at GDSC Surat"],
  ["Now", "Document-processing infrastructure at InfraDock AI, and client builds"],
];

/* About. A gig poster: red, black, one condensed face set very large, photographs printed in two inks. */
export default function About() {
  return (
    <main className="pg pg--about" id="main">
      <header className="ab-hero">
        <p className="ab-bill mono">
          <span>About Hitarth Desai</span>
          <span>{person.city} · {person.coords}</span>
          <span>AI systems engineer</span>
        </p>
        <h1 className="ab-title">
          <span>Engineer</span>
          <span>
            <em>by trade.</em>
          </span>
          <span>Lifter &amp;</span>
          <span>guitarist</span>
          <span>
            <em>after hours.</em>
          </span>
        </h1>
        <figure className="ab-hero__pic">
          <img src="/assets/me/stair.jpg" alt="Hitarth Desai walking down a concrete staircase in a white shirt, one hand on the rail." width={1000} height={1250} />
        </figure>
        <span className="ab-star" aria-hidden="true">
          ★
        </span>
      </header>

      <div className="ab-band" aria-hidden="true">
        <div>
          {Array.from({ length: 2 }, (_, k) => (
            <span key={k}>
              {["Engineer", "Powerlifter", "Guitarist", "Surat", "Engineer", "Powerlifter", "Guitarist", "Surat"].map((x, i) => (
                <b key={i}>{x} ★</b>
              ))}
            </span>
          ))}
        </div>
      </div>

      <section className="ab-text">
        <p className="ab-big" data-reveal="">
          I build the infrastructure that turns messy documents into data people can use. The same discipline goes into client work: websites, software and SaaS products, built from scratch.
        </p>
        <dl className="ab-facts">
          {FACTS.map(([k, v]) => (
            <div key={k} data-reveal="">
              <dt className="mono">{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="ab-acts" aria-label="After hours">
        <article className="ab-act" data-reveal="">
          <figure>
            <img src="/assets/me/chalk.jpg" alt="Hitarth chalking his hands in a gym before a lift." width={1200} height={800} loading="lazy" />
          </figure>
          <p className="mono">Powerlifting · Under the bar</p>
          <h2>Gold.</h2>
          <p>I’ve won gold internationally in powerlifting, a sport built around the squat, bench press and deadlift.</p>
        </article>
        <article className="ab-act ab-act--b" data-reveal="">
          <figure>
            <img src="/assets/me/soundcheck.jpg" alt="Hitarth laughing with an electric guitar at a soundcheck." width={1200} height={800} loading="lazy" />
          </figure>
          <p className="mono">Guitar · Metal in drop A</p>
          <h2>Drop A.</h2>
          <p>I play metal and hard rock on a Schecter Demon-6 FR. Opeth and Lorna Shore are two of my favourites.</p>
        </article>
        <figure className="ab-detail ab-detail--a" aria-hidden="true">
          <img src="/assets/me/barbell.jpg" alt="" width={960} height={640} loading="lazy" />
        </figure>
        <figure className="ab-detail ab-detail--b" aria-hidden="true">
          <img src="/assets/me/guitar.jpg" alt="" width={960} height={640} loading="lazy" />
        </figure>
      </section>

      <figure className="ab-quote" data-reveal="">
        <blockquote>“The discipline of progressive overload turns out to map surprisingly well onto debugging distributed systems.”</blockquote>
        <figcaption>
          <a className="btn btn--solid" href="/contact?from=/about">
            Start a project →
          </a>
          <a className="btn" href={person.resume} download="Hitarth-Desai-Resume.pdf">
            Résumé (PDF) ↓
          </a>
        </figcaption>
      </figure>

      <Faq title="The short version." list={ABOUT_QA} />
      <Door from="/about" />
      <Foot />
      <JsonLd data={graph({ ...webPage("/about", TITLE, DESC, "ProfilePage"), mainEntity: { "@id": ID.person } }, faqPage("/about", ABOUT_QA), crumbs(["Hitarth Desai", "/"], ["About"]))} />
    </main>
  );
}
