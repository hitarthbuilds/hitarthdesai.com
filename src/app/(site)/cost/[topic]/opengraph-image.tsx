import { OG_SIZE, ogCard } from "@/lib/og";
import { costBySlug, costs } from "@/site/lib/cost";
import { money } from "@/site/lib/pricing";
import { COST } from "@/site/lib/routes";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "A cost guide by Hitarth Desai";

export const generateStaticParams = () => costs.map((c) => ({ topic: c.slug }));

/* Each guide's card: the question, and the figure it opens on. */
export default async function Image({ params }: { params: Promise<{ topic: string }> }) {
  const c = costBySlug((await params).topic);
  if (!c) return ogCard({ kicker: "Cost guide", title: "What it costs.", bg: COST.bg, ink: COST.ink, acc: COST.key });
  const from = c.lcd.over.startsWith("Fixed") ? `${money(c.lcd.usd)}, fixed` : `From about ${money(c.lcd.usd)}`;
  return ogCard({ kicker: "Cost guide", title: c.h1, foot: from, bg: COST.bg, ink: COST.ink, acc: COST.key });
}
