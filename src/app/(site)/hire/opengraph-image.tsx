import { OG_SIZE, ogCard } from "@/lib/og";
import { HIRE } from "@/site/lib/routes";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "Hire Hitarth Desai: AI engineer and web developer";

export default function Image() {
  return ogCard({ kicker: "Hire", title: "Hire Hitarth Desai.", foot: "AI systems · Next.js · SaaS · Stores", bg: HIRE.bg, ink: HIRE.ink, acc: "#ffd84a" });
}
