import { OG_SIZE, ogCard } from "@/lib/og";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "Client work by Hitarth Desai: nine builds";

/* This page's own card, in this page's colours. */
export default function Image() {
  return ogCard({ kicker: "Client work", title: "Nine builds. None of them look related.", foot: "Websites · Stores · Products", bg: "#0a0a0a", ink: "#f5f5f0", acc: "#d2ff3a" });
}
