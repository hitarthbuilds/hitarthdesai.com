import type { Metadata } from "next";
import { Door, Foot } from "@/site/components/Door";
import JsonLd from "@/site/components/JsonLd";
import NotesIndex from "@/site/components/notes/NotesIndex";
import { day } from "@/site/lib/notes";
import { allNotes } from "@/site/lib/posts";
import { abs, crumbs, graph, ID, webPage } from "@/site/lib/seo";
import { featuredNotes, person } from "@/site/lib/site";
import "./notes.css";

const DESC = "Field notes by Hitarth Desai on running language models in production: extraction pipelines, validation, evaluation, and the build log of SeerFlow.";

export const metadata: Metadata = {
  title: "Field notes on production AI systems",
  description: DESC,
  alternates: { canonical: "/blog", types: { "application/rss+xml": "/rss.xml" } },
  openGraph: { type: "website", url: "/blog", title: "Field notes on production AI systems · Hitarth Desai", description: DESC },
};

/* Notes. A newspaper: a masthead, a lead story, two more above the fold, a pull quote, and the index at the back. */
export default function Notes() {
  const notes = allNotes();
  const front = featuredNotes.map((slug) => notes.find((n) => n.slug === slug)).filter((n) => n !== undefined);
  const [lead, ...rest] = front.length ? front : notes.slice(0, 3);

  return (
    <main className="pg pg--notes" id="main">
      <header className="np-mast">
        <p className="np-mast__top mono">
          <span>Vol. 01</span>
          <span>{person.city}</span>
          <span>{notes.length} notes</span>
          <span>Latest: {day(notes[0].date)}</span>
        </p>
        <h1 className="np-mast__title">Field Notes</h1>
        <p className="np-mast__sub">
          <span>{notes.length} notes on the unglamorous parts of production AI.</span>
          <span className="mono">
            Written by Hitarth Desai · <a href="/rss.xml">RSS</a>
          </span>
        </p>
      </header>

      <section className="np-front" aria-label="Featured notes">
        {lead ? (
          <article className="np-lead" data-reveal="">
            <a href={`/blog/${lead.slug}`} data-cursor="Read">
              <figure>
                <img src={lead.cover} alt={lead.alt} width={1600} height={1067} fetchPriority="high" />
              </figure>
              <p className="np-kick mono">
                Lead · <time dateTime={lead.date}>{day(lead.date)}</time> · {lead.min} min read
              </p>
              <h2>{lead.title}</h2>
              <p className="np-lead__text">{lead.excerpt}</p>
              <p className="np-more mono">Read the note →</p>
            </a>
          </article>
        ) : null}
        <div className="np-side">
          {rest.map((n) => (
            <article key={n.slug} data-reveal="">
              <a href={`/blog/${n.slug}`} data-cursor="Read">
                <figure>
                  <img src={n.thumb} alt={n.alt} width={720} height={480} loading="lazy" />
                </figure>
                <p className="np-kick mono">
                  <time dateTime={n.date}>{day(n.date)}</time> · {n.min} min read
                </p>
                <h3>{n.title}</h3>
                <p>{n.excerpt}</p>
              </a>
            </article>
          ))}
        </div>
      </section>

      <figure className="np-pull" data-reveal="">
        <blockquote>“A validation failure is not an exception to hide. It is a record your system does not yet know how to trust.”</blockquote>
        <figcaption className="mono">
          From <a href="/blog/dead-letter-queues-llm-extraction-pipelines">the note on dead-letter queues</a>
        </figcaption>
      </figure>

      <NotesIndex notes={notes} />
      <Door from="/blog" />
      <Foot />
      <JsonLd
        data={graph(
          {
            ...webPage("/blog", "Field notes on production AI systems", DESC, "Blog"),
            author: { "@id": ID.person },
            blogPost: notes.map((n) => ({ "@type": "BlogPosting", headline: n.title, url: abs(`/blog/${n.slug}`), datePublished: n.date, author: { "@id": ID.person } })),
          },
          crumbs(["Hitarth Desai", "/"], ["Field notes"]),
        )}
      />
    </main>
  );
}
