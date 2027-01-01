import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PROFILE } from "@/content/profile";
import { renderMarkdown } from "@/lib/markdown";
import { getPost } from "@/lib/posts";
import { Door, Foot } from "@/site/components/Door";
import JsonLd from "@/site/components/JsonLd";
import { TocSpy } from "@/site/components/notes/TocSpy";
import { day } from "@/site/lib/notes";
import { allNotes } from "@/site/lib/posts";
import { abs, crumbs, graph, ID } from "@/site/lib/seo";
import "../notes.css";
import "./post.css";

export const dynamicParams = false;

export function generateStaticParams() {
  return allNotes().map((n) => ({ slug: n.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const post = getPost((await params).slug);
  if (!post) return {};
  const m = post.meta;
  return {
    title: { absolute: m.seoTitle ?? `${m.title} · ${PROFILE.name}` },
    description: m.description,
    keywords: m.tags,
    authors: [{ name: PROFILE.name, url: PROFILE.url }],
    alternates: { canonical: `/blog/${m.slug}` },
    openGraph: { type: "article", siteName: PROFILE.name, title: m.title, description: m.description, publishedTime: m.date, authors: [PROFILE.name], tags: m.tags, url: `/blog/${m.slug}` },
    twitter: { card: "summary_large_image", title: m.title, description: m.description, creator: "@hitarthbuilds" },
  };
}

/* One note, set as a newspaper article: headline, standfirst, a contents rail, the text, and what to read next. */
export default async function PostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = getPost(slug);
  if (!post) notFound();
  const { meta } = post;
  const { html, headings } = await renderMarkdown(post.body);
  const all = allNotes();
  const i = all.findIndex((n) => n.slug === slug);
  const me = all[i];
  const newer = all[(i - 1 + all.length) % all.length];
  const older = all[(i + 1) % all.length];
  // Notes on the same subjects: the same series first, then nearest in time.
  const when = Date.parse(meta.date);
  const related = all
    .filter((n) => n.slug !== slug && n.slug !== newer.slug && n.slug !== older.slug)
    .map((n) => ({ n, same: n.series === me.series ? 1 : 0, gap: Math.abs(Date.parse(n.date) - when) }))
    .sort((a, b) => b.same - a.same || a.gap - b.gap)
    .slice(0, 3)
    .map((r) => r.n);
  const words = post.body.replace(/```[\s\S]*?```/g, " ").split(/\s+/).filter(Boolean).length;
  const toc =
    headings.length > 2 ? (
      <ol>
        {headings.map((h) => (
          <li key={h.id} className={h.depth === 3 ? "sub" : undefined}>
            <a href={`#${h.id}`}>{h.text}</a>
          </li>
        ))}
      </ol>
    ) : null;

  return (
    <main className="pg pg--notes pg--post" id="main">
      <article>
        <header className="post-head">
          <p className="np-mast__top mono">
            <a href="/blog" data-cursor="All notes">
              ← Field Notes
            </a>
            <time dateTime={meta.date}>{day(meta.date)}</time>
            <span>{meta.readMinutes} min read</span>
            <span>By {PROFILE.name}</span>
          </p>
          <h1 className="post-title">{meta.title}</h1>
          {meta.excerpt ? <p className="post-stand">{meta.excerpt}</p> : null}
        </header>
        <figure className="post-cover">
          <img src={me.cover} alt={me.alt} width={1600} height={1067} fetchPriority="high" decoding="async" />
        </figure>
        {toc ? (
          <details className="post-toc-m">
            <summary className="mono">
              <span>In this note</span>
              <i aria-hidden="true">{headings.length} sections</i>
            </summary>
            <nav aria-label="In this note">{toc}</nav>
          </details>
        ) : null}
        <div className="post-body">
          {toc ? (
            <nav className="post-toc" aria-label="In this note">
              <h2 className="mono">In this note</h2>
              {toc}
            </nav>
          ) : (
            <span />
          )}
          <div className="post-text">
            <div className="prose" dangerouslySetInnerHTML={{ __html: html }} />
            {meta.tags.length > 0 ? (
              <ul className="post-tags mono" aria-label="Topics">
                {meta.tags.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            ) : null}
            <aside className="post-by">
              <img src="/assets/me/portrait.webp" alt="Hitarth Desai" width={96} height={96} loading="lazy" />
              <p>
                <b>Written by {PROFILE.name}</b>, an AI systems engineer in Surat, India. He builds websites, software and AI systems for clients, and writes these notes from the work.{" "}
                <a href="/about">About him</a> · <a href={`/contact?from=/blog/${meta.slug}`}>Work with him</a>
              </p>
            </aside>
          </div>
        </div>
      </article>

      <a className="post-cta" href={`/contact?from=/blog/${meta.slug}`} data-cursor="Start a project">
        <span className="mono">Building something like this?</span>
        <b>Tell me what you’re building →</b>
      </a>

      <section className="post-more" aria-labelledby="post-more-title">
        <h2 id="post-more-title">Keep reading</h2>
        <ol>
          {related.map((n) => (
            <li key={n.slug}>
              <a href={`/blog/${n.slug}`} data-cursor="Read">
                <figure>
                  <img src={n.thumb} alt={n.alt} width={720} height={480} loading="lazy" decoding="async" />
                </figure>
                <p className="np-kick mono">
                  <time dateTime={n.date}>{day(n.date)}</time> · {n.min} min read
                </p>
                <h3>{n.title}</h3>
                <p>{n.excerpt}</p>
              </a>
            </li>
          ))}
        </ol>
        <nav className="post-seq" aria-label="Newer and older notes">
          <a href={`/blog/${newer.slug}`} data-cursor="Read">
            <span className="mono">← Newer note</span>
            <b>{newer.title}</b>
          </a>
          <a href={`/blog/${older.slug}`} data-cursor="Read">
            <span className="mono">Older note →</span>
            <b>{older.title}</b>
          </a>
        </nav>
      </section>

      <Door from="/blog" />
      <Foot />
      <TocSpy />
      <JsonLd
        data={graph(
          {
            "@type": "BlogPosting",
            "@id": `${abs(`/blog/${meta.slug}`)}#article`,
            headline: meta.title,
            description: meta.description,
            datePublished: meta.date,
            dateModified: meta.date,
            image: abs(me.cover),
            author: { "@id": ID.person },
            publisher: { "@id": ID.person },
            mainEntityOfPage: abs(`/blog/${meta.slug}`),
            isPartOf: { "@id": ID.site },
            inLanguage: "en",
            wordCount: words,
            keywords: meta.tags.join(", "),
            articleSection: me.series === "seerflow" ? "SeerFlow build log" : "LLM pipelines",
          },
          crumbs(["Hitarth Desai", "/"], ["Field notes", "/blog"], [meta.title]),
        )}
      />
    </main>
  );
}
