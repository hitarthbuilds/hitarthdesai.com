import type { Metadata } from "next";
import { PROFILE } from "@/content/profile";
import { Clock } from "@/site/components/client-bits";
import { Door, Foot } from "@/site/components/Door";
import EnquiryForm from "@/site/components/EnquiryForm";
import JsonLd from "@/site/components/JsonLd";
import { Ext } from "@/site/components/ui";
import { crumbs, graph, ID, webPage } from "@/site/lib/seo";
import { person } from "@/site/lib/site";
import { saidSomething } from "@/site/lib/voices";
import "./contact.css";

const TITLE = "Hire Hitarth Desai: start a project";
const DESC = "Tell Hitarth Desai what you want built: a website, a store, software, a SaaS product or an AI system. He works remotely with clients anywhere.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESC,
  alternates: { canonical: "/contact" },
  openGraph: { type: "website", url: "/contact", title: `${TITLE} · ${PROFILE.name}`, description: DESC },
};

const NEXT = [
  ["You send the brief.", "A few lines is enough to start."],
  ["I reply by email,", "with questions or with a scope."],
  ["You get a price before any work starts.", "Fixed for the two plans, quoted for the rest."],
];

/* Contact. One colour, one weight. The form is the first thing on the page. */
export default async function Contact() {
  const said = await saidSomething();
  const voice = said[0];
  return (
    <main className="pg pg--contact" id="main">
      <header className="ct-hero">
        <p className="ct-top mono">
          <span>Contact</span>
          <span>
            {person.city} · <Clock /> IST
          </span>
          <span>Remote · worldwide</span>
        </p>
        <div className="ct-grid">
          <div className="ct-say">
            <h1 className="ct-title">
              <span>Tell me</span>
              <span>what you’re</span>
              <span>
                building<i>.</i>
              </span>
            </h1>
            <p className="ct-lede">I work remotely with teams anywhere, on a scoped project or a few days a week. Send a few lines and I’ll reply by email.</p>
            <ol className="ct-next">
              {NEXT.map(([lead, rest], i) => (
                <li key={lead}>
                  <span className="mono">0{i + 1}</span>
                  <p>
                    <b>{lead}</b> {rest}
                  </p>
                </li>
              ))}
            </ol>
          </div>
          <EnquiryForm />
        </div>
      </header>

      {voice ? (
        <figure className="ct-voice" data-reveal="">
          <blockquote>“{voice.quote.text}”</blockquote>
          <figcaption className="mono">
            <b>{voice.quote.name}</b> · {voice.quote.role} · <a href={voice.href}>See the {voice.short} build →</a>
          </figcaption>
        </figure>
      ) : null}

      <nav className="ct-ways" aria-label="Other ways to get in touch">
        <Ext href={person.linkedin} className="ct-way" cursor="Opens LinkedIn">
          <span className="mono">01</span>
          <span className="ct-way__label">Message on LinkedIn</span>
          <span className="ct-way__note mono">Rather not use a form</span>
          <span className="ct-way__go" aria-hidden="true">
            ↗
          </span>
        </Ext>
        <a href="/pricing#quote" className="ct-way" data-cursor="Open the price builder">
          <span className="mono">02</span>
          <span className="ct-way__label">Price it first</span>
          <span className="ct-way__note mono">Two fixed prices and a quote builder</span>
          <span className="ct-way__go" aria-hidden="true">
            →
          </span>
        </a>
        <a href={person.resume} download="Hitarth-Desai-Resume.pdf" className="ct-way" data-cursor="Download">
          <span className="mono">03</span>
          <span className="ct-way__label">Résumé (PDF)</span>
          <span className="ct-way__note mono">One page</span>
          <span className="ct-way__go" aria-hidden="true">
            ↓
          </span>
        </a>
      </nav>

      <section className="ct-else">
        <p className="mono">Elsewhere</p>
        <ul>
          {person.links.map((l) => (
            <li key={l.href}>
              <Ext href={l.href}>{l.label} ↗</Ext>
            </li>
          ))}
        </ul>
      </section>

      <Door from="/contact" />
      <Foot />
      <JsonLd
        data={graph(
          { ...webPage("/contact", TITLE, DESC, "ContactPage"), mainEntity: { "@id": ID.person } },
          crumbs(["Hitarth Desai", "/"], ["Contact"]),
        )}
      />
    </main>
  );
}
