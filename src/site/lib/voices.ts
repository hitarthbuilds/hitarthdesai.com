import "server-only";
import { voices } from "@/lib/testimonials";
import { cases, type Case } from "./cases";

/*
  What clients said. On the live site these come from the admin panel (/admin/testimonials): publish, edit or
  hide one there and the pages that show it are rebuilt. Without a database (a laptop, a preview build) the
  quotes written in lib/site.ts stand in, so the layout can still be seen.
*/

/* A testimonial is filed under a slug from TESTIMONIAL_PROJECTS (src/lib/testimonials.ts); these are the ones whose page has another id here. */
const CASE_OF: Record<string, string> = { "shah-bv": "shahbv" };

export type Said = Case & { quote: NonNullable<Case["quote"]> };

/** The nine builds, each with the testimonial that is published for it, if there is one. */
export async function casesWithVoices(): Promise<Case[]> {
  if (!process.env.DATABASE_URL) return cases;
  const list = (await voices()).filter((v) => v.quote);
  const by = new Map<string, Case["quote"]>();
  for (const v of list) {
    const id = v.slug ? (CASE_OF[v.slug] ?? v.slug) : "";
    if (id && !by.has(id)) by.set(id, { text: v.quote, name: v.name, role: [v.role, v.client].filter(Boolean).join(", ") });
  }
  return cases.map((c) => ({ ...c, quote: by.get(c.id) }));
}

export const saidSomething = async () => (await casesWithVoices()).filter((c): c is Said => !!c.quote);
