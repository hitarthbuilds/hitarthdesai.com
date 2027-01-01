import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPosts } from "@/lib/posts";
import HireSheet from "@/site/components/hire/HireSheet";
import JsonLd from "@/site/components/JsonLd";
import { hireBySlug, hires } from "@/site/lib/hire";
import { abs, crumbs, faqPage, graph, ID, webPage } from "@/site/lib/seo";
import { casesWithVoices } from "@/site/lib/voices";
import "../hire.css";

type Props = { params: Promise<{ role: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => hires.map((h) => ({ role: h.slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const h = hireBySlug((await params).role);
  if (!h) return {};
  const path = `/hire/${h.slug}`;
  return {
    title: h.title,
    description: h.desc,
    alternates: { canonical: path },
    openGraph: { type: "website", url: path, title: `${h.title} · Hitarth Desai`, description: h.desc },
  };
}

/* One role a buyer searches for, on a drawing sheet of its own. The words are in lib/hire.ts. */
export default async function Page({ params }: Props) {
  const h = hireBySlug((await params).role);
  if (!h) notFound();
  const path = `/hire/${h.slug}`;
  const all = await casesWithVoices();
  const cases = h.proof.ids.flatMap((id) => all.find((c) => c.id === id) ?? []);
  const posts = getPosts();
  const notes = h.notes.flatMap((slug) => posts.find((p) => p.slug === slug) ?? []).map((p) => ({ slug: p.slug, title: p.title }));

  return (
    <>
      <HireSheet h={h} cases={cases} notes={notes} />
      <JsonLd
        data={graph(
          webPage(path, h.title, h.desc),
          {
            "@type": "Service",
            "@id": `${abs(path)}#service`,
            name: `${h.service.type} by Hitarth Desai`,
            serviceType: h.service.type,
            description: h.desc,
            url: abs(path),
            provider: { "@id": ID.practice },
            areaServed: h.local
              ? [
                  { "@type": "City", name: "Surat" },
                  { "@type": "State", name: "Gujarat" },
                  { "@type": "Country", name: "India" },
                ]
              : "Worldwide",
            // Where a quote starts, in US dollars. Only the landing page and the care plan are fixed; the page says which this is.
            offers: { "@type": "Offer", url: abs(path), priceCurrency: "USD", priceSpecification: { "@type": "PriceSpecification", minPrice: h.service.from, priceCurrency: "USD" } },
          },
          faqPage(path, h.qa),
          crumbs(["Hitarth Desai", "/"], ["Hire", "/hire"], [h.label]),
        )}
      />
    </>
  );
}
