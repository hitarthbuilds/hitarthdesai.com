import { OG_SIZE, ogCard } from "@/lib/og";
import { caseById, cases } from "@/site/lib/cases";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "A client build by Hitarth Desai";

export const generateStaticParams = () => cases.map((c) => ({ id: c.id }));

/* Each client's card is set in the client's own colours, with their initial behind the name. */
export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const c = caseById((await params).id);
  if (!c) return ogCard({ kicker: "Client work", title: "Client work" });
  return ogCard({ kicker: c.concept && !/concept/i.test(c.type) ? `${c.type} · concept` : c.type, title: c.short, foot: c.field, bg: c.bg, ink: c.ink, acc: c.veil === c.bg ? c.acc : c.veil, initial: c.initial });
}
