import "server-only";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { db, q } from "@/lib/engine/db";
import { cases } from "@/site/lib/cases";

/**
 * Client testimonials. They are written in the admin panel (/admin/testimonials), kept in the
 * `testimonials` table, and shown on the site once published: on the home page, on the client's own
 * page under /work and beside the enquiry form (src/site/lib/voices.ts).
 */
export type Testimonial = {
  id: string;
  quote: string;
  name: string;
  role: string;
  company: string;
  /** The build this is about (a slug from TESTIMONIAL_PROJECTS), if it is one of those on the site. */
  project: string | null;
  published: boolean;
  position: number;
  updated_at: string;
};

/* Testimonials filed before the site was rebuilt keep the slug they were saved under. */
const STORED_AS: Record<string, string> = { shahbv: "shah-bv" };

/**
 * The builds a testimonial can be filed under: every client build on the site (src/site/lib/cases.ts)
 * but the concept. Only a testimonial filed under one of these is drawn on the site, because each is
 * shown in its client's colours, on the home page and on that client's own page.
 */
export const TESTIMONIAL_PROJECTS = cases.filter((c) => !c.concept).map((c) => ({ slug: STORED_AS[c.id] ?? c.id, name: c.name }));

/** Saving in the admin panel expires this, so the site picks the change up at once. */
export const TESTIMONIALS_TAG = "testimonials";
/** The pages that draw testimonials; the admin actions ask for these to be built again. */
export const TESTIMONIAL_PATHS: [path: string, type?: "page"][] = [["/"], ["/contact"], ["/work/[id]", "page"]];

/** A published testimonial as the site reads it. */
export type Voice = {
  id: string;
  quote: string;
  name: string;
  role: string;
  /** The company as written under the name: what was typed, or else the project's name. */
  client: string;
  /** The build it is filed under (a slug from TESTIMONIAL_PROJECTS), or null when it is filed under none. */
  slug: string | null;
};

type Row = Pick<Testimonial, "id" | "quote" | "name" | "role" | "company" | "project">;

function shape(row: Row): Voice {
  const project = TESTIMONIAL_PROJECTS.find((p) => p.slug === row.project) ?? null;
  return { id: row.id, quote: row.quote, name: row.name, role: row.role, client: row.company || project?.name || "", slug: project?.slug ?? null };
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

/** The published testimonials. None yet, or no database, is an empty list, and the site falls back to what is written in src/site/lib/site.ts. */
export const voices = cache(async (): Promise<Voice[]> => {
  try {
    return (await published()).map(shape);
  } catch (error) {
    if (process.env.DATABASE_URL && process.env.NODE_ENV === "production") console.error("Testimonials could not be read:", error);
    return [];
  }
});
