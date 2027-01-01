import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPosts } from "@/lib/posts";
import CostGuide from "@/site/components/cost/CostGuide";
import JsonLd from "@/site/components/JsonLd";
import { COST_UPDATED, costBySlug, costs, worked } from "@/site/lib/cost";
import { abs, crumbs, faqPage, graph, ID } from "@/site/lib/seo";
import "../cost.css";

type Props = { params: Promise<{ topic: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => costs.map((c) => ({ topic: c.slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = costBySlug((await params).topic);
  if (!c) return {};
  const path = `/cost/${c.slug}`;
  return {
    title: c.title,
    description: c.desc,
    alternates: { canonical: path },
    openGraph: { type: "article", url: path, title: `${c.title} · Hitarth Desai`, description: c.desc, publishedTime: COST_UPDATED, modifiedTime: COST_UPDATED, authors: ["Hitarth Desai"] },
  };
}

/* One question about money. The words and the figures are in lib/cost.ts; the figures come from lib/site.ts. */
export default async function Page({ params }: Props) {
  const c = costBySlug((await params).topic);
  if (!c) notFound();
  const path = `/cost/${c.slug}`;
  const posts = getPosts();
  const notes = c.notes.flatMap((slug) => posts.find((p) => p.slug === slug) ?? []).map((p) => ({ slug: p.slug, title: p.title }));

  return (
    <>
      <CostGuide c={c} notes={notes} />
      <JsonLd
        data={graph(
          {
            "@type": "Article",
            "@id": `${abs(path)}#article`,
            headline: c.title,
            description: c.desc,
            url: abs(path),
            mainEntityOfPage: abs(path),
            image: abs(worked(c.examples[0].id).c.cover),
            datePublished: COST_UPDATED,
            dateModified: COST_UPDATED,
            inLanguage: "en",
            author: { "@id": ID.person },
            publisher: { "@id": ID.person },
            isPartOf: { "@id": ID.site },
            about: c.label,
          },
          faqPage(path, c.qa),
          crumbs(["Hitarth Desai", "/"], ["Pricing", "/pricing"], [c.h1]),
        )}
      />
    </>
  );
}
