import type { CSSProperties } from "react";
import type { Metadata } from "next";
import { Foot } from "@/site/components/Door";
import Me from "@/site/components/home/Me";
import Ring from "@/site/components/home/Ring";
import JsonLd from "@/site/components/JsonLd";
import { Arrow, Split } from "@/site/components/ui";
import { cases } from "@/site/lib/cases";
import { allNotes } from "@/site/lib/posts";
import { pages } from "@/site/lib/routes";
import { abs, graph, OFFERS, PRACTICE } from "@/site/lib/seo";
import { services } from "@/site/lib/site";
import { saidSomething } from "@/site/lib/voices";
import "./home.css";

export const metadata: Metadata = { alternates: { canonical: "/" } };

const pad = (n: number) => String(n).padStart(2, "0");

/* Home: the person, then the ring of nine client sites, what five clients said, and the doors to every other page. */
export default async function Home() {
  const quoted = await saidSomething();
  return (
    <main className="pg pg--home" id="main">
      <Me />
      <Ring />

      <section className="hclaim">
        <p className="eyebrow mono" data-reveal="">
          <span>
            <b>Hitarth Desai</b> Websites · Software · AI systems
          </span>
          <span>Surat, India</span>
        </p>
        <Split as="h2" className="display hclaim__title" text="Nine builds. _None of them look related._" />
        <div className="hclaim__grid">
          <p className="hclaim__text" data-reveal="">
            I build the whole thing: the page people see, the checkout that takes their money, the desk where staff run the orders. Then the layer underneath it, the AI systems that stay reliable
            under real traffic. Each one is built from scratch around the client, which is why this site gives every one of them a page in their own colours and type.
          </p>
          <dl className="facts">
            <div data-reveal="">
              <dt>{pad(cases.length)}</dt>
              <dd>client builds, each with its own page</dd>
            </div>
            <div data-reveal="">
              <dt>{pad(quoted.length)}</dt>
              <dd>clients quoted, below</dd>
            </div>
            <div data-reveal="">
              <dt>{allNotes().length}</dt>
              <dd>field notes on production AI</dd>
            </div>
            <div data-reveal="">
              <dt>
                <em>Gold</em>
              </dt>
              <dd>international powerlifting</dd>
            </div>
          </dl>
        </div>
        <div className="marquee" aria-hidden="true">
          <div className="marquee__row">
            {[0, 1].map((k) => (
              <span className="marquee__set" key={k}>
                {services.map((s) => (
                  <span key={s}>
                    {s}
                    <i>✦</i>
                  </span>
                ))}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* With nothing published there is nothing to quote, and the section is left out. */}
      {quoted.length > 0 && (
        <section className="voices" id="voices" aria-label="What clients say">
          {quoted.map((c, i) => (
            <article className={`voice w--${c.id}`} key={c.id} style={{ "--v-bg": c.bg, "--v-ink": c.ink, "--v-hi": c.veil } as CSSProperties}>
              <span className="voice__initial wf" aria-hidden="true">
                {c.initial}
              </span>
              <p className="voice__meta mono">
                <b>
                  In their words · {pad(i + 1)} / {pad(quoted.length)}
                </b>
                <span>{c.name}</span>
                <span>{c.type}</span>
              </p>
              <blockquote className="voice__text wf">“{c.quote.text}”</blockquote>
              <footer className="voice__by">
                <p>
                  <b>{c.quote.name}</b>
                  <span className="mono">{c.quote.role}</span>
                </p>
                <a className="btn" href={c.href} data-cursor={`Enter ${c.short}`}>
                  See the {c.short} build <Arrow dir="right" />
                </a>
              </footer>
            </article>
          ))}
        </section>
      )}

      <section className="rooms">
        <p className="eyebrow mono" data-reveal="">
          <span>
            <b>The rest of the site</b> Six more pages
          </span>
          <span>Each one is designed differently</span>
        </p>
        <Split as="h2" className="display" text="Pick _a door._" />
        <div className="rooms__grid">
          {pages.slice(1).map((p, i) => (
            <a key={p.href} href={p.href} className={`room door--${p.slug}`} style={{ background: p.bg, color: p.ink }} data-reveal="" data-cursor="Go">
              <span className="mono">
                0{i + 2} · {p.kicker}
              </span>
              <span className="door__label">{p.label}</span>
            </a>
          ))}
        </div>
      </section>

      <Foot />
      <JsonLd
        data={graph(
          { ...PRACTICE, hasOfferCatalog: OFFERS },
          {
            "@type": "ItemList",
            name: "Client builds by Hitarth Desai",
            numberOfItems: cases.length,
            itemListElement: cases.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: `${c.name}: ${c.type}`, url: abs(c.href) })),
          },
        )}
      />
    </main>
  );
}
