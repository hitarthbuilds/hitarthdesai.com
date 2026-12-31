import type { Metadata } from "next";
import { SubHeader } from "@/components/SubHeader";
import { PROFILE } from "@/content/profile";
import { NoteCards, type Note } from "@/components/NoteCards";
import { NoteBrowser, type BrowseNote } from "@/components/NoteBrowser";
import { NotePicker } from "@/components/NotePicker";
import { FEATURED_NOTES, NOTE_TOPICS, topicsOf } from "@/content/notes";
import { coverOf, formatDate, getPosts } from "@/lib/posts";
import "@/styles/case.css";
import "@/styles/blog.css";

export const metadata: Metadata = {
  title: "Field notes",
  description: "Field notes by Hitarth Desai on making LLMs reliable in production, and on the architecture of SeerFlow: payments, returns and forecasts for D2C brands.",
  alternates: { canonical: "/blog" },
  // Without its own entry the page inherits the home page's title and URL when shared.
  openGraph: {
    type: "website",
    siteName: PROFILE.name,
    title: `Field notes — ${PROFILE.name}`,
    description: "Field notes on making LLMs reliable in production, and on building SeerFlow.",
    url: "/blog",
  },
};

export default function BlogIndex() {
  const posts = getPosts();
  const featured: Note[] = FEATURED_NOTES.flatMap((n) => {
    const m = posts.find((p) => p.slug === n.slug);
    if (!m) return [];
    const cover = coverOf(n.slug);
    return [{ slug: n.slug, title: n.label, date: m.date, dateLabel: formatDate(m.date), readMinutes: m.readMinutes, art: cover.src, thumb: cover.thumb, alt: cover.alt, excerpt: m.excerpt ?? m.description }];
  });
  const browse: BrowseNote[] = posts.map((p) => {
    const cover = coverOf(p.slug);
    const excerpt = p.excerpt ?? p.description;
    return { slug: p.slug, title: p.title, excerpt, date: p.date, dateLabel: formatDate(p.date), readMinutes: p.readMinutes, thumb: cover.thumb, alt: cover.alt, topics: topicsOf(p.tags), hay: [p.title, excerpt, ...p.tags].join(" ").toLowerCase() };
  });
  const topics = NOTE_TOPICS.map((t) => ({ key: t.key, label: t.label, count: browse.filter((n) => n.topics.includes(t.key)).length })).filter((t) => t.count > 0);
  return (
    <div className="case-body" data-tone="dark">
      <SubHeader back={{ href: "/", label: "Home" }} />
      <main id="main" className="blog-main">
        <section className="blog-intro" aria-labelledby="blog-title">
          <h1 id="blog-title" className="dx" data-reveal="words">
            <span className="w">
              <span className="wi">Field</span>
            </span>{" "}
            <span className="w">
              <span className="wi" style={{ "--i": 1 } as React.CSSProperties}>
                <span className="mk">
                  notes<span className="dot">.</span>
                </span>
              </span>
            </span>
          </h1>
          <p data-reveal="up" style={{ "--delay": "200ms" } as React.CSSProperties}>Making LLMs reliable in production: structured outputs, pipeline infrastructure, and the unglamorous layer in between.</p>
        </section>
        <section className="blog-featured" aria-label="Start here">
          <p className="mono blog-count">
            <b>Start here</b>
            <span>Three to read first</span>
          </p>
          <NoteCards notes={featured} />
        </section>
        <section className="fl-sec" aria-labelledby="fl-title">
          <p className="mono blog-count">
            <b id="fl-title">Or let the board pick</b>
            <span>One note, at random</span>
          </p>
          <NotePicker notes={posts.map((p) => ({ slug: p.slug, title: p.title, dateLabel: formatDate(p.date), readMinutes: p.readMinutes }))} />
        </section>
        <NoteBrowser notes={browse} topics={topics} />
      </main>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Blog",
            name: `Field notes — ${PROFILE.name}`,
            url: `${PROFILE.url}/blog`,
            author: { "@type": "Person", name: PROFILE.name, url: PROFILE.url, jobTitle: PROFILE.title },
            blogPost: posts.map((p) => ({
              "@type": "BlogPosting",
              headline: p.title,
              url: `${PROFILE.url}/blog/${p.slug}`,
              datePublished: p.date,
            })),
          }),
        }}
      />
    </div>
  );
}
