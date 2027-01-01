import { OG_SIZE, ogCard } from "@/lib/og";
import { hireBySlug, hires } from "@/site/lib/hire";
import { HIRE } from "@/site/lib/routes";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "Hire Hitarth Desai";

export const generateStaticParams = () => hires.map((h) => ({ role: h.slug }));

/* Each sheet's card, in drawing-paper blue. */
export default async function Image({ params }: { params: Promise<{ role: string }> }) {
  const h = hireBySlug((await params).role);
  return ogCard({ kicker: "Hire", title: h ? `${h.h1.thin} ${h.h1.solid}` : "Hire Hitarth Desai.", foot: "A fixed price before work starts", bg: HIRE.bg, ink: HIRE.ink, acc: "#ffd84a" });
}
