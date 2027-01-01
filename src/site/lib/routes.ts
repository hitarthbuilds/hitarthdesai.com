import { caseById, cases } from "./cases";

/*
  Every page has its own design, and its own way of arriving.
  This is the list of pages and, for each, the curtain that covers the screen while you travel to it.

    cols    nine columns in the nine client colours (home)
    bands   nine bands that turn out to be the page itself (work)
    letter  a field of colour with the client's initial cut out of it; you fall through the letter (each client)
    rows    scanlines (systems)
    sheet   a sheet of newsprint slid over the desk (notes)
    feed    till paper fed down in steps (pricing)
    iris    a circle opening from where you clicked (about)
    slash   a slanted block (contact)
    grid    squares of drawing paper, filled in outwards from where you clicked (the hire sheets)
    equals  an equals sign that grows until it is the whole screen (the cost guides)
*/
export type Kind = "letter" | "cols" | "bands" | "rows" | "sheet" | "feed" | "iris" | "slash" | "grid" | "equals";
export type Route = { kind: Kind; color: string; ink: string; colors?: string[]; id?: string; initial?: string };

/* The two families of pages that sit outside the ring of seven: the hire sheets and the cost guides. */
export const HIRE = { bg: "#0b3aa6", ink: "#eef4ff" };
export const COST = { bg: "#1b1c1f", ink: "#f2f0ea", key: "#ff6a1a" };

export type Page = { href: string; slug: string; label: string; kicker: string; bg: string; ink: string; kind: Kind };

export const pages: Page[] = [
  { href: "/", slug: "home", label: "Home", kicker: "Nine sites in a ring", bg: "#0a0a0a", ink: "#f5f5f0", kind: "cols" },
  { href: "/work", slug: "work", label: "Work", kicker: "All nine builds, priced", bg: "#0a0a0a", ink: "#f5f5f0", kind: "bands" },
  { href: "/systems", slug: "systems", label: "Systems", kicker: "The AI layer", bg: "#030504", ink: "#7dffa0", kind: "rows" },
  { href: "/blog", slug: "notes", label: "Notes", kicker: "Field notes, in full", bg: "#efe9dc", ink: "#15130f", kind: "sheet" },
  { href: "/pricing", slug: "pricing", label: "Pricing", kicker: "Two plans and a quote builder", bg: "#0f3d2e", ink: "#f6f1e3", kind: "feed" },
  { href: "/about", slug: "about", label: "About", kicker: "Engineer, lifter, guitarist", bg: "#d9d6cd", ink: "#0b0b0b", kind: "iris" },
  { href: "/contact", slug: "contact", label: "Contact", kicker: "Start a project", bg: "#ff4d1f", ink: "#0a0a0a", kind: "slash" },
];

export const pageBy = (href: string) => pages.find((p) => p.href === href) ?? pages[0];
export const nextPage = (href: string) => pages[(pages.findIndex((p) => p.href === href) + 1) % pages.length];

const clean = (path: string) => (path.length > 1 ? path.replace(/\/+$/, "") : path);

export function routeFor(path: string): Route {
  const p = clean(path);
  const id = p.startsWith("/work/") ? p.slice(6) : "";
  const c = id ? caseById(id) : undefined;
  if (c) return { kind: "letter", color: c.veil, ink: c.ink, id: c.id, initial: c.initial };
  if (p === "/hire" || p.startsWith("/hire/")) return { kind: "grid", color: HIRE.bg, ink: HIRE.ink };
  if (p.startsWith("/cost/")) return { kind: "equals", color: COST.key, ink: COST.bg };
  // A note opens the way the paper it belongs to does.
  const page = pageBy(p.startsWith("/blog/") ? "/blog" : p);
  return { kind: page.kind, color: page.kind === "feed" ? "#f6f1e3" : page.bg, ink: page.ink, colors: cases.map((x) => x.bg) };
}
