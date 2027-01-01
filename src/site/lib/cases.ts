import { extras, worlds, type Preset, type Testimonial } from "./site";

/*
  The nine client builds as one list, in the shape the case pages, the ring and the work index all read.
  Copy and palettes come from lib/site.ts. What is added here is how each page is laid out and how you enter it.
*/

export type Point = { title?: string; text: string; img?: string; phone?: boolean; cap?: string };
/* stack: cards that pile up as you scroll. rail: a sideways run. sheet: a drawing sheet of four. notes: two written notes beside the screen. */
export type Layout = "stack" | "rail" | "sheet" | "notes";

export type Case = {
  id: string;
  no: number;
  initial: string;
  name: string;
  short: string;
  host: string;
  url: string;
  href: string;
  field: string;
  type: string;
  concept: boolean;
  line: string;
  points: Point[];
  stack: string[];
  cover: string;
  alt: string;
  phone?: string;
  quote?: Testimonial;
  preset: Preset;
  links: { label: string; href: string }[];
  bg: string;
  ink: string;
  acc: string;
  accInk: string;
  /* The colour of the curtain you pass through on the way in, and of the big initial on the home ring. */
  veil: string;
  layout: Layout;
};

type Entry = { initial: string; veil: string; layout: Layout; bg?: string; ink?: string; acc?: string; accInk?: string };

const ENTRY: Record<string, Entry> = {
  shott: { initial: "S", veil: "#fdcc0d", layout: "stack" },
  grassroot: { initial: "G", veil: "#1d1914", layout: "sheet" },
  fossae: { initial: "F", veil: "#e9dcc6", layout: "rail" },
  pooja: { initial: "P", veil: "#ffb8ca", layout: "stack" },
  barenature: { initial: "B", veil: "#dba63f", layout: "stack" },
  arytrains: { initial: "A", veil: "#d9d9de", layout: "rail" },
  shahbv: { initial: "S", veil: "#2443e6", layout: "sheet" },
  seerflow: { initial: "S", veil: "#8b7cff", layout: "notes", bg: "#0c0a1d", ink: "#efeeff", acc: "#8b7cff", accInk: "#0c0a1d" },
  reaxon: { initial: "R", veil: "#0d1b3d", layout: "notes", bg: "#eef2f7", ink: "#0d1b3d", acc: "#1f4fff", accInk: "#ffffff" },
};

const fromWorlds: Case[] = worlds.map((w, i) => {
  const e = ENTRY[w.id];
  const shot = (n: number) => `/assets/work/${w.id}-${n}.jpg`;
  return {
    id: w.id,
    no: i + 1,
    initial: e.initial,
    name: w.name,
    short: w.short ?? w.name,
    host: w.host,
    url: w.url,
    href: `/work/${w.id}`,
    field: w.field,
    type: w.type,
    concept: !!w.concept,
    line: w.line,
    points: [
      { text: w.points[0], img: shot(2), cap: w.shots[1] },
      { text: w.points[1], img: shot(3), cap: w.shots[2] },
      { text: w.points[2], img: `/assets/work/${w.id}-m.jpg`, phone: true, cap: "On a phone" },
      { text: w.points[3], img: shot(4), cap: w.shots[3] },
    ],
    stack: w.stack,
    cover: shot(1),
    alt: `${w.name}: ${w.shots[0]}.`,
    phone: `/assets/work/${w.id}-m.jpg`,
    quote: w.quote,
    preset: w.preset,
    links: [{ label: `Visit ${w.host.length > 20 ? "the site" : w.host}`, href: w.url }],
    bg: w.bg,
    ink: w.ink,
    acc: w.acc,
    accInk: w.accInk,
    veil: e.veil,
    layout: e.layout,
  };
});

const fromExtras: Case[] = extras.map((x, i) => {
  const e = ENTRY[x.id];
  return {
    id: x.id,
    no: worlds.length + i + 1,
    initial: e.initial,
    name: x.name,
    short: x.name.split(" ")[0],
    host: x.host,
    url: x.url,
    href: `/work/${x.id}`,
    field: x.field,
    type: x.type,
    concept: false,
    line: x.line,
    points: x.notes.map((n) => ({ title: n.title, text: n.text })),
    stack: x.stack,
    cover: x.image,
    alt: x.alt,
    quote: x.quote,
    preset: x.preset,
    links: x.links,
    bg: e.bg!,
    ink: e.ink!,
    acc: e.acc!,
    accInk: e.accInk!,
    veil: e.veil,
    layout: e.layout,
  };
});

export const cases: Case[] = [...fromWorlds, ...fromExtras];
export const caseById = (id: string) => cases.find((c) => c.id === id);
export const nextCase = (id: string) => cases[(cases.findIndex((c) => c.id === id) + 1) % cases.length];
export const quoted = cases.filter((c) => c.quote);
