import "server-only";
import { randomInt } from "node:crypto";
import { PROJECTS } from "@/content/projects";
import { q } from "@/lib/engine/db";
import { getPosts } from "@/lib/posts";

/**
 * Tagged links to share: hitarthdesai.com/go/<code> sends people to a page with UTM tags on it, so
 * GA4 knows which post, comment or message brought them. The code doubles as the campaign name.
 */
export const PLACES: Record<string, { label: string; medium: string }> = {
  linkedin: { label: "LinkedIn", medium: "social" },
  x: { label: "X", medium: "social" },
  reddit: { label: "Reddit", medium: "social" },
  hackernews: { label: "Hacker News", medium: "social" },
  instagram: { label: "Instagram", medium: "social" },
  facebook: { label: "Facebook", medium: "social" },
  whatsapp: { label: "WhatsApp", medium: "message" },
  email: { label: "Email", medium: "email" },
  upwork: { label: "Upwork or another freelance site", medium: "profile" },
  github: { label: "GitHub", medium: "profile" },
  other: { label: "Somewhere else", medium: "link" },
};

export type SharedLink = { code: string; place: string; medium: string; path: string; note: string | null; created_at: string };

/** Every page a link may point to. */
export const sharePages = () => [
  { path: "/contact", title: "Start a project (form)" },
  { path: "/", title: "Home" },
  { path: "/blog", title: "All posts" },
  ...getPosts().map((p) => ({ path: `/blog/${p.slug}`, title: `Post: ${p.title}` })),
  ...PROJECTS.map((p) => ({ path: `/projects/${p.slug}`, title: `Project: ${p.name}` })),
];

const LETTERS = "abcdefghjkmnpqrstuvwxyz23456789";

export async function createLink(place: string, path: string, note: string) {
  const code = `${place}-${Array.from({ length: 5 }, () => LETTERS[randomInt(LETTERS.length)]).join("")}`;
  await q(`insert into links (code, place, medium, path, note) values ($1, $2, $3, $4, $5)`, [code, place, PLACES[place].medium, path, note || null]);
  return code;
}

export const listLinks = () => q<SharedLink>(`select * from links order by created_at desc limit 50`);

export async function findLink(code: string) {
  if (!/^[a-z0-9-]{3,40}$/.test(code)) return null;
  const [link] = await q<SharedLink>(`select * from links where code = $1`, [code]);
  return link ?? null;
}
