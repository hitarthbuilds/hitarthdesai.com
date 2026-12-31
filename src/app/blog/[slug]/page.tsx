import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TocSpy } from "@/components/TocSpy";
import { ProjectCta } from "@/components/ProjectCta";
import { SubHeader } from "@/components/SubHeader";
import { Words } from "@/components/Words";
import { PROFILE } from "@/content/profile";
import { formatDate, getPost, getPosts, coverOf } from "@/lib/posts";
import { renderMarkdown } from "@/lib/markdown";
import "@/styles/case.css";
import "@/styles/blog.css";

export const dynamicParams = false;

export function generateStaticParams() {
  return getPosts().map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const post = getPost((await params).slug);
  if (!post) return {};
  const m = post.meta;
  return {
    title: { absolute: m.seoTitle ?? `${m.title} — ${PROFILE.name}` },
    description: m.description,
    alternates: { canonical: `/blog/${m.slug}` },
    openGraph: { type: "article", siteName: PROFILE.name, title: m.title, description: m.description, publishedTime: m.date, authors: [PROFILE.name], tags: m.tags, url: `/blog/${m.slug}` },
  };
}

export default async function PostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = getPost(slug);
  if (!post) notFound();
  const { meta } = post;
  const { html, headings } = await renderMarkdown(post.body);
  const all = getPosts();
  const i = all.findIndex((p) => p.slug === slug);
  const prev = all[(i - 1 + all.length) % all.length];
  const next = all[(i + 1) % all.length];
  const cover = coverOf(slug);
  // Notes on the same subjects: most tags in common first, then nearest in time.
  const mine = new Set(meta.tags.map((t) => t.toLowerCase()));
  const when = Date.parse(meta.date);
  const related = all
    .filter((p) => p.slug !== slug && p.slug !== prev.slug && p.slug !== next.slug)
    .map((p) => ({ p, shared: p.tags.filter((t) => mine.has(t.toLowerCase())).length, gap: Math.abs(Date.parse(p.date) - when) }))
    .sort((a, b) => b.shared - a.shared || a.gap - b.gap)
    .slice(0, 3)
    .map((r) => r.p);
  const toc = headings.length > 2 && (
    <ol>
      {headings.map((h) => (
        <li key={h.id} className={h.depth === 3 ? "sub" : undefined}>
          <a href={`#${h.id}`}>{h.text}</a>
        </li>
      ))}
    </ol>
  );

  return (
    <div className="case-body" data-tone="light">
      <SubHeader back={{ href: "/blog", label: "Field notes" }} />
      <main id="main" className="blog-main">
        <article>
          <header className="post-head">
            <p className="case-meta" data-reveal="up">
              <time dateTime={meta.date}>{formatDate(meta.date)}</time>
              <i aria-hidden="true">/</i>
              {meta.readMinutes} min read
              <i aria-hidden="true">/</i>
              {PROFILE.name}
            </p>
            <h1 className="post-title" data-reveal="words">
              <Words text={meta.title} />
            </h1>
            {meta.excerpt && (
              <p className="post-excerpt" data-reveal="up" style={{ "--delay": "260ms" } as React.CSSProperties}>
                {meta.excerpt}
              </p>
            )}
          </header>
          <figure className="post-cover" data-reveal="up" style={{ "--delay": "320ms" } as React.CSSProperties}>
            <img src={cover.src} alt={cover.alt} width={1600} height={1067} fetchPriority="high" decoding="async" />
          </figure>
          {toc && (
            <details className="post-toc-m">
              <summary>
                <span>On this page</span>
                <i aria-hidden="true">{headings.length} sections</i>
              </summary>
              <nav aria-label="On this page">{toc}</nav>
            </details>
          )}
          <div className="post-body">
            {toc && (
              <nav className="post-toc" aria-label="On this page">
                <h2>On this page</h2>
                {toc}
              </nav>
            )}
            <div>
              <div className="prose" dangerouslySetInnerHTML={{ __html: html }} />
              {meta.tags.length > 0 && (
                <ul className="post-tags" aria-label="Topics">
                  {meta.tags.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </article>
      </main>
      <ProjectCta from={`/blog/${meta.slug}`} />
      <footer className="case-footer case-footer--posts sheet" data-tone="dark">
        <section className="post-more" aria-labelledby="post-more-title">
          <p className="mono kick">
            <b id="post-more-title">Keep reading</b>
            <span>On the same subjects</span>
          </p>
          <ol className="blog-grid blog-grid--row">
            {related.map((p, n) => {
              const c = coverOf(p.slug);
              return (
                <li key={p.slug} data-reveal="up" style={{ "--delay": `${n * 80}ms` } as React.CSSProperties}>
                  <a className="blog-card" href={`/blog/${p.slug}`} data-cursor="Read" data-pt-label="Field note">
                    <span className="blog-card-art">
                      <img src={c.thumb} alt={c.alt} width={720} height={480} loading="lazy" decoding="async" />
                    </span>
                    <span className="mono note-meta">
                      <time dateTime={p.date}>{formatDate(p.date)}</time>
                      <span>{p.readMinutes} min read</span>
                    </span>
                    <span className="blog-card-title">{p.title}</span>
                    <span className="blog-card-excerpt">{p.excerpt ?? p.description}</span>
                  </a>
                </li>
              );
            })}
          </ol>
        </section>
        <nav className="post-seq" aria-label="Newer and older notes">
          <a className="case-foot-item" href={`/blog/${prev.slug}`} data-cursor="Read" data-pt-label="Field note">
            <span>← Newer note</span>
            <strong>{prev.title}</strong>
          </a>
          <a className="case-foot-item case-foot-next" href={`/blog/${next.slug}`} data-cursor="Read" data-pt-label="Field note">
            <span>Older note →</span>
            <strong>{next.title}</strong>
          </a>
        </nav>
      </footer>
      <TocSpy />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Article",
            headline: meta.title,
            description: meta.description,
            datePublished: meta.date,
            dateModified: meta.date,
            image: `${PROFILE.url}/blog/${meta.slug}/opengraph-image`,
            author: { "@type": "Person", name: PROFILE.name, url: PROFILE.url, jobTitle: PROFILE.title, sameAs: PROFILE.sameAs },
            mainEntityOfPage: `${PROFILE.url}/blog/${meta.slug}`,
            keywords: meta.tags.join(", "),
          }),
        }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: PROFILE.name, item: PROFILE.url },
              { "@type": "ListItem", position: 2, name: "Field notes", item: `${PROFILE.url}/blog` },
              { "@type": "ListItem", position: 3, name: meta.title },
            ],
          }),
        }}
      />
    </div>
  );
}
