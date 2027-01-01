import { OG_SIZE, ogCard } from "@/lib/og";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "Pricing: a landing page is $750, the care plan is $299 a month";

/* This page's own card, in this page's colours. */
export default function Image() {
  return ogCard({ kicker: "Pricing", title: "Landing page $750. Care plan $299 a month.", foot: "Everything else is quoted", bg: "#0f3d2e", ink: "#f6f1e3", acc: "#e9c46a" });
}
