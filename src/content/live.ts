import { PROJECTS } from "./projects";

/** The six projects that are live sites, with the address shown beside each capture and a short name for tight columns. */
export const LIVE = [
  { slug: "seerflow", short: "SeerFlow", url: "https://seerflow.in/", host: "seerflow.in" },
  { slug: "shott", short: "SHOTT", url: "https://shott.in/", host: "shott.in" },
  { slug: "shah-bv", short: "Shah BV", url: "https://shahbv.vercel.app/", host: "shahbv.vercel.app" },
  { slug: "reaxon", short: "Reaxon", url: "https://reaxon.in/", host: "reaxon.in" },
  { slug: "fossae", short: "FOSSAE", url: "https://fossae.in/", host: "fossae.in" },
  { slug: "barenature", short: "BareNature", url: "https://barenature.co.in/", host: "barenature.co.in" },
].map((l) => ({ ...l, project: PROJECTS.find((p) => p.slug === l.slug)! }));
