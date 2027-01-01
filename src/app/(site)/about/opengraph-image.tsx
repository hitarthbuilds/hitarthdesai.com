import { OG_SIZE, ogCard } from "@/lib/og";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "About Hitarth Desai";

/* This page's own card, in this page's colours. */
export default function Image() {
  return ogCard({ kicker: "About", title: "Engineer by trade. Lifter and guitarist after hours.", foot: "Surat, India", bg: "#e5231b", ink: "#0b0b0b", acc: "#0b0b0b" });
}
