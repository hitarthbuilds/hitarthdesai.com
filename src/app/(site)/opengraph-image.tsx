import { OG_SIZE, ogCard } from "@/lib/og";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "Hitarth Desai: websites, software and AI systems";

/* The card every page shares unless it has its own. */
export default function Image() {
  return ogCard({ kicker: "AI systems engineer", title: "Hitarth Desai", foot: "Websites · Software · AI systems" });
}
