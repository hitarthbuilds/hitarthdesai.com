import { pricing as P, type Preset } from "./site";

export type Currency = "usd" | "inr";

export type Quote = {
  base: string;
  addons: string[];
  langs: number;
  pages: number;
  rush: boolean;
  care: number;
  /* Set when the quote was loaded from a client build ("price one like it"). */
  like: string | null;
};

export const defaultQuote: Quote = { base: "site", addons: ["cms"], langs: 0, pages: 0, rush: false, care: 0, like: null };

export function money(usd: number, cur: Currency = "usd"): string {
  if (cur === "inr") return "₹" + (Math.round((usd * P.inrPerUsd) / 500) * 500).toLocaleString("en-IN");
  return "$" + Math.round(usd).toLocaleString("en-US");
}

/* ₹ in lakh, the way a founder in Surat would say it. */
export function lakh(usd: number): string {
  return "₹" + ((usd * P.inrPerUsd) / 100000).toFixed(1) + " lakh";
}

export const baseById = (id: string) => P.bases.find((b) => b.id === id) ?? P.bases[0];
export const addonApplies = (addonId: string, baseId: string) => !P.addons.find((a) => a.id === addonId)?.hideFor?.includes(baseId);

export function presetQuote(p: Preset, like: string | null = null): Quote {
  return { base: p.base, addons: [...p.addons], langs: p.langs ?? 0, pages: p.pages ?? 0, rush: false, care: 0, like };
}

export function computeQuote(q: Quote) {
  const base = baseById(q.base);
  let weeks = base.weeks;
  const lines: { label: string; usd: number }[] = [{ label: base.name, usd: base.price }];

  for (const a of P.addons) {
    if (q.addons.includes(a.id) && addonApplies(a.id, base.id)) {
      lines.push({ label: a.name, usd: a.price });
      weeks += a.weeks;
    }
  }
  if (q.langs) {
    lines.push({ label: `${q.langs} extra language${q.langs > 1 ? "s" : ""}`, usd: q.langs * P.perLanguage });
    weeks += q.langs * 0.25;
  }
  if (q.pages) {
    lines.push({ label: `${q.pages} extra page layout${q.pages > 1 ? "s" : ""}`, usd: q.pages * P.perPage });
    weeks += q.pages * 0.25;
  }

  const subtotal = lines.reduce((s, l) => s + l.usd, 0);
  const rush = q.rush ? Math.round(subtotal * (P.rushMultiplier - 1)) : 0;
  const build = subtotal + rush;
  if (q.rush) weeks *= 0.7;
  weeks = Math.max(1, Math.ceil(weeks));

  let paid = 0;
  const schedule = P.schedule.map((s, i) => {
    const usd = i === P.schedule.length - 1 ? build - paid : Math.round(build * s.share);
    paid += usd;
    return { label: s.label, share: s.share, usd };
  });

  return {
    base,
    lines,
    subtotal,
    rush,
    build,
    weeks,
    schedule,
    care: q.care * P.care.perMonth,
    fixedOnly: !!base.fixed && lines.length === 1 && !q.rush,
  };
}

/* What a build like this one would be quoted at today, in US dollars. */
export const estimate = (p: Preset) => computeQuote(presetQuote(p)).build;

export function quoteAsText(q: Quote, cur: Currency, ref: string): string {
  const r = computeQuote(q);
  const out = [`Indicative quote ${ref} from hitarthdesai.com/pricing`, ""];
  if (q.like) out.push(`Modelled on: ${q.like}`);
  r.lines.forEach((l) => out.push(`- ${l.label}: ${money(l.usd, cur)}`));
  if (r.rush) out.push(`- Rush: +${money(r.rush, cur)}`);
  out.push("", `${r.fixedOnly ? "Fixed price" : "Build, about"}: ${money(r.build, cur)}`, `Timeline: about ${r.weeks} week${r.weeks > 1 ? "s" : ""}`);
  out.push("Schedule: " + r.schedule.map((s) => `${Math.round(s.share * 100)}% ${s.label.toLowerCase()} (${money(s.usd, cur)})`).join(", "));
  if (q.care) out.push(`Care plan: ${q.care} months, ${money(r.care, cur)}`);
  return out.join("\n");
}
