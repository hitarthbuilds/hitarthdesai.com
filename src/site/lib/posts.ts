// Server-only: the field notes, read from content/blog when the site is built.
import { coverOf, getPosts } from "@/lib/posts";
import type { Note } from "./notes";

/** Every note, newest first, in the shape the newspaper pages draw. */
export function allNotes(): Note[] {
  return getPosts().map((p) => {
    const c = coverOf(p.slug);
    const seer = p.slug.includes("seerflow") || p.tags.some((t) => /seerflow/i.test(t));
    return { slug: p.slug, title: p.title, date: p.date, min: p.readMinutes, excerpt: p.excerpt ?? p.description, series: seer ? "seerflow" : "llm", cover: c.src, thumb: c.thumb, alt: c.alt };
  });
}
