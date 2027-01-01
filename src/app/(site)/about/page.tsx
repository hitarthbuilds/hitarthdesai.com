import type { Metadata } from "next";
import { Door, Foot } from "@/site/components/Door";
import Faq from "@/site/components/Faq";
import JsonLd from "@/site/components/JsonLd";
import { Ext } from "@/site/components/ui";
import { ABOUT_QA } from "@/site/lib/answers";
import { cases } from "@/site/lib/cases";
import { hires } from "@/site/lib/hire";
import { allNotes } from "@/site/lib/posts";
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

const BAND = ["Engineer", "Powerlifter", "Guitarist", "Surat"];

/*
  About. A gig poster on grey stock: black ink, one hot colour, one condensed face set very large,
  and the photographs left in black and white.
*/
export default function About() {
  // The rest of the bill. The counts are read from the site, so they stay true.
  const bill = [
    { href: "/work", name: "Client work", line: `${cases.length} builds, each one priced` },
    { href: "/systems", name: "AI systems", line: "The layer underneath them" },
    { href: "/blog", name: "Field notes", line: `${allNotes().length} notes on production AI` },
    { href: "/hire", name: "For hire", line: `${hires.length} roles, with prices` },
  ];

  return (
    <main className="pg pg--about" id="main">
      <header className="ab-hero">
        <p className="ab-bill mono">
          <span>About Hitarth Desai</span>
          <span>
            {person.city} · {person.coords}
          </span>
          <span>AI systems engineer</span>
        </p>
        <div className="ab-hero__grid">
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
          <div className="ab-hero__side">
            <div className="ab-hero__frame">
              <figure className="ab-hero__pic">
                <img src="/assets/me/stair.jpg" alt="Hitarth Desai walking down a concrete staircase in a white shirt, one hand on the rail." width={1000} height={1250} />
              </figure>
              <span className="ab-star" aria-hidden="true">
                ★
              </span>
            </div>
            <p className="ab-hero__go">
              <a className="btn btn--solid" href="/contact?from=/about">
                Start a project →
              </a>
              <a className="btn" href={person.resume} download="Hitarth-Desai-Resume.pdf">
                Résumé (PDF) ↓
              </a>
            </p>
          </div>
        </div>
      </header>

      <div className="ab-band" aria-hidden="true">
        <div>
          {[0, 1].map((k) => (
            <span key={k}>
              {[...BAND, ...BAND].map((x, i) => (
                <b key={i}>
                  {x} <i>★</i>
                </b>
              ))}
            </span>
          ))}
        </div>
      </div>

      <section className="ab-text">
        <p className="ab-big" data-reveal="">
          I build the infrastructure that turns messy documents into data people can use. The same discipline goes into client work: websites, software and SaaS products, <mark>built from scratch.</mark>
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
          <figure className="ab-act__pic">
            <img src="/assets/me/chalk.jpg" alt="Hitarth chalking his hands in a gym before a lift." width={1200} height={800} loading="lazy" />
          </figure>
          <p className="mono">Powerlifting · Under the bar</p>
          <h2>
            Gold<i>.</i>
          </h2>
          <div className="ab-act__foot">
            <p>I’ve won gold internationally in powerlifting, a sport built around the squat, bench press and deadlift.</p>
            <figure className="ab-act__detail" aria-hidden="true">
              <img src="/assets/me/barbell.jpg" alt="" width={960} height={640} loading="lazy" />
            </figure>
          </div>
        </article>
        <article className="ab-act ab-act--b" data-reveal="">
          <figure className="ab-act__pic">
            <img src="/assets/me/soundcheck.jpg" alt="Hitarth laughing with an electric guitar at a soundcheck." width={1200} height={800} loading="lazy" />
          </figure>
          <p className="mono">Guitar · Metal in drop A</p>
          <h2>Drop A.</h2>
          <div className="ab-act__foot">
            <p>I play metal and hard rock on a Schecter Demon-6 FR. Opeth and Lorna Shore are two of my favourites.</p>
            <figure className="ab-act__detail" aria-hidden="true">
              <img src="/assets/me/guitar.jpg" alt="" width={960} height={640} loading="lazy" />
            </figure>
          </div>
        </article>
      </section>

      <section className="ab-lineup" aria-labelledby="ab-lineup-title">
        <p className="ab-lineup__head mono">
          <b id="ab-lineup-title">Also on the bill</b>
          <span>The day job, in four parts</span>
        </p>
        {bill.map((x, i) => (
          <a key={x.href} className="ab-row" href={x.href} data-reveal="" data-cursor="Go">
            <span className="ab-row__no mono">0{i + 1}</span>
            <b>{x.name}</b>
            <span className="ab-row__line mono">{x.line}</span>
            <i aria-hidden="true">→</i>
          </a>
        ))}
      </section>

      <figure className="ab-quote" data-reveal="">
        <blockquote>
          “The discipline of <em>progressive overload</em> turns out to map surprisingly well onto debugging distributed systems.”
        </blockquote>
        <figcaption>
          <a className="btn btn--solid" href="/contact?from=/about">
            Start a project →
          </a>
          <a className="btn" href="/work">
            See the {cases.length} builds →
          </a>
        </figcaption>
      </figure>

      <Faq title="The short version." list={ABOUT_QA} />

      <section className="ab-tabs" aria-labelledby="ab-tabs-title">
        <p className="ab-tabs__head mono">
          <b id="ab-tabs-title">Take one</b>
          <span>Where else to find me</span>
        </p>
        <ul>
          {person.links.map((l) => (
            <li key={l.href}>
              <Ext href={l.href}>
                <span>{l.label}</span>
              </Ext>
            </li>
          ))}
          <li>
            <a href={person.resume} download="Hitarth-Desai-Resume.pdf">
              <span>Résumé</span>
            </a>
          </li>
        </ul>
      </section>

      <Door from="/about" />
      <Foot />
      <JsonLd data={graph({ ...webPage("/about", TITLE, DESC, "ProfilePage"), mainEntity: { "@id": ID.person } }, faqPage("/about", ABOUT_QA), crumbs(["Hitarth Desai", "/"], ["About"]))} />
    </main>
  );
}
