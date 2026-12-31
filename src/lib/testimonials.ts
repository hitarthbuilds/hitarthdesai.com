import "server-only";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { LIVE } from "@/content/live";
import { PROJECTS } from "@/content/projects";
import { db, q } from "@/lib/engine/db";

/**
 * Client testimonials. They are written in the admin panel (/admin/testimonials), kept in the
 * `testimonials` table, and shown on the site once published: on the home page, the Work page, the
 * client's own case study and beside the enquiry form.
 */
export type Testimonial = {
  id: string;
  quote: string;
  name: string;
  role: string;
  company: string;
  /** The case study this is about (a slug from content/projects.ts), if it has one on the site. */
  project: string | null;
  published: boolean;
  position: number;
  updated_at: string;
};

/** Saving in the admin panel expires this, so the site picks the change up at once. */
export const TESTIMONIALS_TAG = "testimonials";
/** The pages that draw testimonials; the admin actions ask for these to be built again. */
export const TESTIMONIAL_PATHS: [path: string, type?: "page"][] = [["/"], ["/work"], ["/contact"], ["/projects/[slug]", "page"]];

/** A testimonial as the site draws it, with its client's site and case study worked out. */
export type Voice = {
  id: string;
  quote: string;
  name: string;
  role: string;
  /** The company as written under the name. */
  client: string;
  /** A short name for the list of clients. */
  label: string;
  slug: string | null;
  host: string | null;
  url: string | null;
  shot: string | null;
  /** An outline standing in for a testimonial; only ever drawn on a developer's machine. */
  empty: boolean;
};

type Row = Pick<Testimonial, "id" | "quote" | "name" | "role" | "company" | "project">;

function shape(row: Row): Voice {
  const project = PROJECTS.find((p) => p.slug === row.project) ?? null;
  const live = LIVE.find((l) => l.slug === row.project) ?? null;
  const client = row.company || project?.name || "";
  return {
    id: row.id,
    quote: row.quote,
    name: row.name,
    role: row.role,
    client,
    label: live?.short ?? (client || row.name),
    slug: project?.slug ?? null,
    host: live?.host ?? null,
    url: live?.url ?? null,
    shot: live ? `/work/live/${live.slug}-s.webp` : null,
    empty: false,
  };
}

/** Every testimonial, hidden ones included, in the order the site shows them. For the admin panel. */
export const listTestimonials = () =>
  q<Testimonial>(`select id::text as id, quote, name, role, company, project, published, position, updated_at from testimonials order by position, id`);

// The public pages read through Next's data cache, so a visit never waits on the database. The read
// throws when the database can't be reached, which keeps a failure from being remembered as "none".
const published = unstable_cache(
  async () => {
    try {
      return (await db().query(`select id::text as id, quote, name, role, company, project from testimonials where published order by position, id`)) as Row[];
    } catch (error) {
      // The table is made the first time the admin panel or the engine runs; before that there is simply nothing to show.
      if ((error as { code?: string }).code === "42P01") return [];
      throw error;
    }
  },
  ["testimonials-published"],
  { tags: [TESTIMONIALS_TAG], revalidate: 3600 },
);

/**
 * The published testimonials. None yet, or no database, means an empty list and the site leaves
 * its testimonial sections out. On a developer's machine that case is drawn as outlines instead,
 * one per client site, so the layout can be seen before anything is published.
 */
export const voices = cache(async (): Promise<Voice[]> => {
  let rows: Row[] = [];
  try {
    rows = await published();
  } catch (error) {
    if (process.env.DATABASE_URL && process.env.NODE_ENV === "production") console.error("Testimonials could not be read:", error);
  }
  if (rows.length || process.env.NODE_ENV !== "development") return rows.map(shape);
  return LIVE.filter((l) => l.project.category === "Client work").map((l) => ({
    ...shape({ id: `slot-${l.slug}`, quote: "", name: "", role: "", company: "", project: l.slug }),
    empty: true,
  }));
});
