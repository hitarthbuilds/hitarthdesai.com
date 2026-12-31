// Server-only: reads content/blog at build time.
import fs from "node:fs";
import path from "node:path";
import { COVER_ALT } from "@/content/covers";

export type PostMeta = {
  slug: string;
  title: string;
  seoTitle?: string;
  description: string;
  excerpt?: string;
  date: string;
  tags: string[];
  readMinutes: number;
};

const DIR = path.join(process.cwd(), "content/blog");

/** Minimal YAML-frontmatter reader: `key: value` scalars (quoted or bare) and `- item` lists. */
export function parseFrontmatter(src: string): { data: Record<string, string | string[]>; body: string } {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(src);
  if (!m) return { data: {}, body: src };
  const data: Record<string, string | string[]> = {};
  let listKey: string | null = null;
  for (const line of m[1].split(/\r?\n/)) {
    const item = /^\s+-\s+(.*)$/.exec(line);
    if (item && listKey) {
      (data[listKey] as string[]).push(unquote(item[1]));
      continue;
    }
    const kv = /^([\w-]+):\s*(.*)$/.exec(line);
    if (!kv) continue;
    if (kv[2] === "") {
      listKey = kv[1];
      data[listKey] = [];
    } else {
      listKey = null;
      data[kv[1]] = unquote(kv[2]);
    }
  }
  return { data, body: src.slice(m[0].length) };
}

function unquote(v: string) {
  const t = v.trim();
  return (t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'")) ? t.slice(1, -1).replace(/\\"/g, '"') : t;
}

function read(file: string) {
  const { data, body } = parseFrontmatter(fs.readFileSync(path.join(DIR, file), "utf8"));
  const words = body.replace(/```[\s\S]*?```/g, " ").split(/\s+/).filter(Boolean).length;
  const meta: PostMeta = {
    slug: String(data.slug ?? file.replace(/\.mdx?$/, "")),
    title: String(data.title ?? ""),
    seoTitle: data.seoTitle ? String(data.seoTitle) : undefined,
    description: String(data.description ?? ""),
    excerpt: data.excerpt ? String(data.excerpt) : undefined,
    date: String(data.date ?? ""),
    tags: Array.isArray(data.tags) ? data.tags : [],
    readMinutes: Math.max(1, Math.round(words / 230)),
  };
  return { meta, body };
}

/** Every post, newest first (ties broken by title so the order is stable). */
export function getPosts(): PostMeta[] {
  return fs
    .readdirSync(DIR)
    .filter((f) => /\.mdx?$/.test(f))
    .map((f) => read(f).meta)
    .sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title));
}

export function getPost(slug: string) {
  const file = fs.readdirSync(DIR).find((f) => read(f).meta.slug === slug);
  return file ? read(file) : null;
}

const COVERS = path.join(process.cwd(), "public/media/notes");
let covers: string[] | null = null;

/**
 * A note's cover, full size and as a thumbnail. A note published before its cover has been rendered
 * borrows another note's, picked from its slug so it stays the same from build to build.
 */
export function coverOf(slug: string): { src: string; thumb: string; alt: string } {
  covers ??= fs.existsSync(COVERS)
    ? fs.readdirSync(COVERS).filter((f) => f.endsWith(".webp") && !f.endsWith("-s.webp")).map((f) => f.slice(0, -5)).sort()
    : [];
  let name = slug;
  if (!covers.includes(slug) && covers.length) {
    let h = 0;
    for (const c of slug) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    name = covers[h % covers.length];
  }
  return { src: `/media/notes/${name}.webp`, thumb: `/media/notes/${name}-s.webp`, alt: COVER_ALT[name] ?? "" };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-07-24" → "24 Jul 2026" (the date style used across the site). */
export function formatDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return y ? `${String(d).padStart(2, "0")} ${MONTHS[(m || 1) - 1]} ${y}` : "";
}
