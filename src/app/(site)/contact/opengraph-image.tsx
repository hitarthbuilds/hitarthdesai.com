import { OG_SIZE, ogCard } from "@/lib/og";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "Start a project with Hitarth Desai";

/* This page's own card, in this page's colours. */
export default function Image() {
  return ogCard({ kicker: "Start a project", title: "Tell me what you’re building.", foot: "Remote · worldwide", bg: "#ff4d1f", ink: "#0a0a0a", acc: "#0a0a0a" });
}
