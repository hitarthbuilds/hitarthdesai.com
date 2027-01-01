import { OG_SIZE, ogCard } from "@/lib/og";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "AI systems by Hitarth Desai";

/* This page's own card, in this page's colours. */
export default function Image() {
  return ogCard({ kicker: "AI systems", title: "The part nobody screenshots.", foot: "LLM extraction · Evaluation · Open source", bg: "#030504", ink: "#7dffa0", acc: "#7dffa0" });
}
