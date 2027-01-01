import type { Metadata } from "next";
import { notFound } from "next/navigation";
import CasePage from "@/site/components/case/CasePage";
import JsonLd from "@/site/components/JsonLd";
import { caseById, cases, nextCase } from "@/site/lib/cases";
import { abs, crumbs, graph, ID } from "@/site/lib/seo";
import { casesWithVoices } from "@/site/lib/voices";
import "../case.css";

type Props = { params: Promise<{ id: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => cases.map((c) => ({ id: c.id }));

/* "Booking platform" reads "booking platform" mid-sentence; "SaaS product" keeps its capitals. */
const lower = (s: string) => (/^[A-Z][a-z]+(\s|$)/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = caseById((await params).id);
  if (!c) return {};
  const kind = c.concept ? (/concept/i.test(c.type) ? "" : " concept") : " case study";
  const title = `${c.name}: ${lower(c.type)}${kind}`;
  const by = `${c.line} ${c.concept ? "A concept" : "Designed and built"} by Hitarth Desai`;
  const withStack = `${by} with ${c.stack.slice(0, 3).join(", ")}.`;
  // Search results cut a description at about 160 characters, so the stack is named only when it fits.
  const description = c.stack.length && withStack.length <= 160 ? withStack : `${by}.`;
  return {
    title,
    description,
    alternates: { canonical: c.href },
    openGraph: { type: "article", url: c.href, title: `${title} · Hitarth Desai`, description },
  };
}

/* One client, on a page designed in the client's own colours and type. */
export default async function Page({ params }: Props) {
  const { id } = await params;
  const c = (await casesWithVoices()).find((x) => x.id === id);
  if (!c) notFound();
  return (
    <>
      <CasePage c={c} next={nextCase(id)} />
      <JsonLd
        data={graph(
          {
            "@type": "CreativeWork",
            "@id": `${abs(c.href)}#work`,
            name: c.name,
            headline: `${c.name}: ${lower(c.type)}`,
            description: c.line,
            url: abs(c.href),
            image: abs(c.cover),
            genre: c.field,
            keywords: c.stack.join(", "),
            creator: { "@id": ID.person },
            isPartOf: { "@id": ID.site },
            ...(c.concept ? {} : { sameAs: c.url }),
          },
          crumbs(["Hitarth Desai", "/"], ["Work", "/work"], [c.name]),
        )}
      />
    </>
  );
}
