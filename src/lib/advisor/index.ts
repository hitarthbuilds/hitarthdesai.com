import "server-only";
import { aiProvider } from "@/lib/engine/ai";
import { q } from "@/lib/engine/db";
import { getHealth } from "@/lib/engine/health";
import { gmailSetupProblem, senderAddress } from "@/lib/engine/mailer";
import { getSettings, getState, setState } from "@/lib/engine/settings";
import { START, clientWorth, fade, fitReplies, leadRow, order, rate, replyChance, replyReasons, retainerWorth, typical, type Book, type Dated, type LeadFacts, type ReplyModel } from "./model";

/**
 * "What to do next": reads everything the panel knows (companies, emails, replies, enquiries,
 * payments, testimonials, whether sending works) and returns the steps worth taking, the one
 * expected to bring the most money first. model.ts has the arithmetic; this file gathers the facts,
 * trains the reply model on them and turns each open matter into a priced step.
 */
export type Move =
  | { type: "link"; label: string; href: string; out?: boolean }
  | { type: "do"; label: string; busy: string; run: Run; fields?: Record<string, string> };
/** The server actions a step's button can run (the Home page maps each to its action). */
export type Run = "sending-on" | "check-now" | "answered" | "no-deal" | "paid-again";

export type Advice = {
  key: string;
  title: string;
  /** A few words on why it is here. */
  why: string;
  /** Text needed to act on it: an enquiry's message. */
  body?: string;
  /** Rupees it is expected to bring (chance × worth), or null when it has no price. */
  expected: number | null;
  /** 0 to 1, when the step is a bet on one person. */
  chance: number | null;
  /** The first move is the main button. */
  moves: Move[];
  /** Offer a "They paid" form that records the money against this lead or enquiry. */
  paid?: { lead?: string; enquiry?: string };
  /** Days it stays away after "Later". */
  later: number;
  /** Days in which its chance halves, for a step that loses value by waiting. */
  fades?: number;
};

export type Money = {
  goal: number;
  /** Rupees received this calendar month (India time), and the part of it paid as retainers. */
  month: number;
  retainers: number;
  /** Clients paying a retainer this month, and the usual monthly amount. */
  onRetainer: number;
  usualRetainer: number;
  /** More retainers of the usual size needed for retainers alone to reach the goal. */
  retainersToGo: number;
};

export type Learned = { emailed: number; replies: number; enquiriesClosed: number; enquiriesWon: number; clients: number };
/** What each of the book's numbers was learned from: how often it happened out of how many, or the amounts it averages. */
export type Evidence = {
  reply: { wins: number; tries: number; used: number };
  replyToPaid: { wins: number; tries: number };
  enquiryToPaid: { wins: number; tries: number };
  retainerTaken: { wins: number; tries: number };
  project: { n: number; mean: number | null };
  retainer: { n: number; mean: number | null };
};
export type Plan = {
  advice: Advice[];
  money: Money;
  learned: Learned;
  book: Book;
  /** For /admin/analytics: the reply model itself, the outcomes it was fitted on, and where the book's numbers come from. */
  model: ReplyModel;
  outcomes: Dated[];
  evidence: Evidence;
};

const DAY = 86_400_000;
const VERCEL_ENV = "https://vercel.com/hitarthbuilds-projects/hitarthdesai-forged/settings/environment-variables";
const ms = (value: string | Date | null | undefined) => (value == null ? null : new Date(value).getTime());
const days = (value: string | Date | null | undefined, now: number) => (now - (ms(value) ?? now)) / DAY;
const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const month = (at: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit" }).format(at);
function since(value: string | Date | null | undefined, now: number) {
  const d = days(value, now);
  if (d < 1 / 24) return "just now";
  if (d < 1) return `${Math.max(1, Math.round(d * 24))}h ago`;
  return `${Math.round(d)}d ago`;
}

type LeadRow = {
  id: string;
  company: string;
  role: string | null;
  source: string;
  score: number | null;
  match: number | null;
  status: string;
  contact_email: string | null;
  email_check: string | null;
  posted_at: string | null;
  updated_at: string;
  first_sent: string | null;
  paid: boolean;
};
type PaymentRow = {
  id: string;
  lead_id: string | null;
  enquiry_id: string | null;
  client: string | null;
  amount: number;
  retainer: boolean;
  paid_at: string;
  company: string | null;
  contact_email: string | null;
  enquiry_name: string | null;
  enquiry_email: string | null;
};
type EnquiryRow = {
  id: string;
  name: string;
  email: string;
  message: string;
  budget: string | null;
  country: string | null;
  done: boolean;
  lost: boolean;
  won: boolean;
  created_at: string;
  answered_at: string | null;
};
type Client = { key: string; name: string; email: string | null; total: number; first: number; retainer: PaymentRow | null };

/** Whoever a payment came from: the lead, the enquiry, or the name typed with it. */
export const clientKey = (p: Pick<PaymentRow, "lead_id" | "enquiry_id" | "client">) =>
  p.lead_id ? `lead:${p.lead_id}` : p.enquiry_id ? `enq:${p.enquiry_id}` : `name:${(p.client ?? "").trim().toLowerCase()}`;

export async function getPlan(now = Date.now()): Promise<Plan> {
  const [settings, leads, payments, enquiries, [counts], voices, gmailHealth, aiHealth, later, discovered] = await Promise.all([
    getSettings(),
    q<LeadRow>(
      `select l.id, l.company, l.role, l.source, l.score, l.match, l.status, l.contact_email, l.email_check, l.posted_at, l.updated_at, s.first_sent,
              exists (select 1 from payments p where p.lead_id = l.id) as paid
       from leads l
       left join lateral (select min(e.sent_at) as first_sent from emails e where e.lead_id = l.id and e.status = 'sent') s on true
       where l.status in ('ready', 'queued', 'no_contact', 'contacted', 'done', 'replied', 'unsubscribed', 'skipped')
       order by l.updated_at desc
       limit 3000`,
    ),
    q<PaymentRow>(
      `select p.id, p.lead_id, p.enquiry_id, p.client, p.amount, p.retainer, p.paid_at, l.company, l.contact_email, e.name as enquiry_name, e.email as enquiry_email
       from payments p left join leads l on l.id = p.lead_id left join enquiries e on e.id = p.enquiry_id
       order by p.paid_at desc
       limit 3000`,
    ),
    q<EnquiryRow>(
      `select e.id, e.name, e.email, e.message, e.budget, e.country, e.done, e.lost, e.created_at, e.answered_at,
              exists (select 1 from payments p where p.enquiry_id = e.id) as won
       from enquiries e
       where e.created_at > now() - interval '400 days'
       order by e.created_at desc
       limit 1000`,
    ),
    q<{ failed: number; hidden: number; unread: number }>(
      `select (select count(*)::int from emails where status = 'failed') as failed,
              (select count(*)::int from testimonials where not published) as hidden,
              (select count(*)::int from leads where status = 'new') as unread`,
    ),
    q<{ name: string; company: string }>(`select lower(name) as name, lower(company) as company from testimonials`),
    getHealth("gmail"),
    getHealth("ai"),
    getState<Record<string, number>>("advisor:later"),
    getState<number>("discovered_at"),
  ]);

  // ── Learn ──
  const facts = (l: LeadRow): LeadFacts => ({
    source: l.source,
    role: l.role,
    score: l.score,
    match: l.match,
    verified: l.email_check === "ok",
    fresh: l.posted_at != null && (ms(l.first_sent) ?? now) - (ms(l.posted_at) ?? now) <= 3 * DAY,
  });
  const outcomes: Dated[] = [];
  for (const l of leads) {
    // A company counts once it has had 14 days to answer, whatever it did in them. Counting the quick
    // replies at once and the silent only later makes the reply rate look better than it is.
    if (!l.first_sent || days(l.first_sent, now) <= 14) continue;
    const answered = l.status === "replied" || l.paid;
    const silent = ["contacted", "done", "unsubscribed", "skipped"].includes(l.status);
    if (answered || silent) outcomes.push({ x: leadRow(facts(l)), y: answered ? 1 : 0, at: ms(l.first_sent) ?? now });
  }
  const model = fitReplies(outcomes);

  const clients = new Map<string, Client>();
  for (const p of [...payments].reverse()) {
    const key = clientKey(p);
    const at = ms(p.paid_at) ?? now;
    const client = clients.get(key) ?? {
      key,
      name: p.company ?? p.enquiry_name ?? (p.client?.trim() || "A client"),
      email: p.contact_email ?? p.enquiry_email ?? null,
      total: 0,
      first: at,
      retainer: null,
    };
    client.total += p.amount;
    if (p.retainer) client.retainer = p;
    clients.set(key, client);
  }
  const everyone = [...clients.values()];
  const repliedLeads = leads.filter((l) => l.status === "replied" || l.paid);
  const settledReplies = repliedLeads.filter((l) => l.paid || days(l.updated_at, now) > 30);
  const closed = enquiries.filter((e) => e.won || e.lost || (e.done && days(e.answered_at ?? e.created_at, now) > 45));
  const settledClients = everyone.filter((c) => c.retainer || (now - c.first) / DAY > 30);
  const projects = payments.filter((p) => !p.retainer).map((p) => p.amount);
  const monthlies = payments.filter((p) => p.retainer).map((p) => p.amount);
  const mean = (list: number[]) => (list.length ? list.reduce((sum, n) => sum + n, 0) / list.length : null);
  const evidence: Evidence = {
    reply: { wins: model.replies, tries: model.examples, used: rate(model.replies, model.examples, START.reply) },
    replyToPaid: { wins: settledReplies.filter((l) => l.paid).length, tries: settledReplies.length },
    enquiryToPaid: { wins: closed.filter((e) => e.won).length, tries: closed.length },
    retainerTaken: { wins: settledClients.filter((c) => c.retainer).length, tries: settledClients.length },
    project: { n: projects.length, mean: mean(projects) },
    retainer: { n: monthlies.length, mean: mean(monthlies) },
  };
  const book: Book = {
    replyToPaid: rate(settledReplies.filter((l) => l.paid).length, settledReplies.length, START.replyToPaid),
    enquiryToPaid: rate(closed.filter((e) => e.won).length, closed.length, START.enquiryToPaid),
    retainerTaken: rate(settledClients.filter((c) => c.retainer).length, settledClients.length, START.retainerTaken),
    project: typical(projects, START.project),
    retainer: typical(monthlies, START.retainer),
  };

  // ── Money ──
  const thisMonth = payments.filter((p) => month(ms(p.paid_at) ?? 0) === month(now));
  const retainers = thisMonth.filter((p) => p.retainer);
  const paidAsRetainers = retainers.reduce((sum, p) => sum + p.amount, 0);
  const money: Money = {
    goal: settings.monthlyGoal,
    month: thisMonth.reduce((sum, p) => sum + p.amount, 0),
    retainers: paidAsRetainers,
    onRetainer: new Set(retainers.map(clientKey)).size,
    usualRetainer: book.retainer,
    retainersToGo: Math.max(0, Math.ceil((settings.monthlyGoal - paidAsRetainers) / book.retainer)),
  };

  // ── Price every open matter ──
  const payChance = (l: LeadRow) => replyChance(model, leadRow(facts(l))) * book.replyToPaid;
  const lined = leads.filter((l) => l.contact_email && (l.status === "queued" || l.status === "ready"));
  const linedWorth = lined.reduce((sum, l) => sum + payChance(l) * clientWorth(book), 0);
  const advice: Advice[] = [];

  const missing = [!process.env.ENGINE_SECRET && "ENGINE_SECRET", !process.env.CRON_SECRET && "CRON_SECRET"].filter(Boolean);
  if (missing.length) {
    advice.push({
      key: "server",
      title: `Add ${missing.join(" and ")} in Vercel`,
      why: "Nothing runs on its own until it’s there",
      expected: linedWorth,
      chance: null,
      moves: [{ type: "link", label: "Open Vercel", href: VERCEL_ENV, out: true }],
      later: 1,
    });
  }

  const gmailProblem = gmailSetupProblem() ?? (gmailHealth && !gmailHealth.ok ? gmailHealth.message : null);
  if (gmailProblem) {
    advice.push({
      key: "gmail",
      title: "Connect Gmail",
      why: gmailProblem,
      expected: linedWorth,
      chance: null,
      moves: [
        { type: "link", label: "Create an app password", href: "https://myaccount.google.com/apppasswords", out: true },
        { type: "link", label: "Open Vercel", href: VERCEL_ENV, out: true },
      ],
      later: 1,
    });
  } else if (settings.paused && lined.length) {
    advice.push({
      key: "sending",
      title: "Turn sending on",
      why: `${plural(lined.length, "email is", "emails are")} written and waiting`,
      expected: linedWorth,
      chance: null,
      moves: [{ type: "do", label: "Turn sending on", busy: "Turning on…", run: "sending-on", fields: { paused: "0" } }],
      later: 1,
    });
  }

  for (const e of enquiries) {
    if (e.won || e.lost) continue;
    const wantsRetainer = /care plan|retainer|monthly|maintenance|\/\s?mo\b/i.test(e.message);
    const reply: Move = { type: "link", label: e.done ? "Email them" : "Reply by email", href: `mailto:${encodeURIComponent(e.email)}?subject=${encodeURIComponent("Your project")}`, out: true };
    const noDeal: Move = { type: "do", label: "No deal", busy: "Saving…", run: "no-deal", fields: { id: e.id } };
    if (!e.done) {
      const chance = book.enquiryToPaid * fade(days(e.created_at, now), START.enquiryHalfLife);
      advice.push({
        key: `enquiry:${e.id}`,
        title: `Reply to ${e.name}`,
        why: [`Asked ${since(e.created_at, now)}`, e.country, e.budget].filter(Boolean).join(" · "),
        body: e.message,
        expected: chance * clientWorth(book, wantsRetainer),
        chance,
        moves: [reply, { type: "do", label: "Answered", busy: "Saving…", run: "answered", fields: { id: e.id } }, noDeal],
        paid: { enquiry: e.id },
        later: 1,
        fades: START.enquiryHalfLife,
      });
    } else {
      const quiet = days(e.answered_at ?? e.created_at, now);
      if (quiet < 3 || quiet > 60) continue;
      const chance = book.enquiryToPaid * fade(quiet, START.replyHalfLife);
      advice.push({
        key: `chase:${e.id}`,
        title: `Follow up with ${e.name}`,
        why: `Answered ${since(e.answered_at ?? e.created_at, now)}, no decision yet`,
        body: e.message,
        expected: chance * clientWorth(book, wantsRetainer),
        chance,
        moves: [reply, noDeal],
        paid: { enquiry: e.id },
        later: 4,
        fades: START.replyHalfLife,
      });
    }
  }

  const sender = senderAddress();
  for (const l of leads.filter((l) => l.status === "replied" && !l.paid && days(l.updated_at, now) <= 60).slice(0, 6)) {
    const chance = book.replyToPaid * fade(days(l.updated_at, now), START.replyHalfLife);
    const gmail = l.contact_email && `https://mail.google.com/mail/u/?authuser=${encodeURIComponent(sender)}#search/${encodeURIComponent(`from:${l.contact_email}`)}`;
    advice.push({
      key: `reply:${l.id}`,
      title: `Answer ${l.company}`,
      why: `Replied ${since(l.updated_at, now)}`,
      expected: chance * clientWorth(book),
      chance,
      moves: [...(gmail ? [{ type: "link", label: "Open in Gmail", href: gmail, out: true } as Move] : []), { type: "link", label: "Open company", href: `/admin/leads/${l.id}` }],
      paid: { lead: l.id },
      later: 5,
      fades: START.replyHalfLife,
    });
  }

  for (const c of everyone) {
    const mail: Move[] = c.email ? [{ type: "link", label: "Email them", href: `mailto:${encodeURIComponent(c.email)}`, out: true }] : [];
    const income: Move = { type: "link", label: "Open income", href: "/admin/income" };
    if (c.retainer) {
      const due = days(c.retainer.paid_at, now);
      if (due < 28 || due > 80) continue;
      advice.push({
        key: `due:${c.key}`,
        title: `${c.name}’s retainer is due`,
        why: `Last paid ${inr(c.retainer.amount)} ${since(c.retainer.paid_at, now)}`,
        expected: c.retainer.amount,
        chance: null,
        moves: [{ type: "do", label: `Paid ${inr(c.retainer.amount)} again`, busy: "Adding…", run: "paid-again", fields: { payment: c.retainer.id } }, ...mail],
        later: 5,
      });
    } else if ((now - c.first) / DAY <= 365) {
      advice.push({
        key: `retainer:${c.key}`,
        title: `Offer ${c.name} a retainer`,
        why: `Paid ${inr(c.total)}, nothing monthly yet`,
        expected: book.retainerTaken * retainerWorth(book),
        chance: book.retainerTaken,
        moves: [...mail, income],
        later: 21,
      });
    }
  }

  const ready = leads.filter((l) => l.status === "ready" && l.contact_email);
  if (!settings.autoQueue && ready.length) {
    advice.push({
      key: "approve",
      title: `Send ${plural(ready.length, "email")} waiting for your OK`,
      why: "Written, not lined up yet",
      expected: ready.reduce((sum, l) => sum + payChance(l) * clientWorth(book), 0),
      chance: null,
      moves: [{ type: "link", label: "Review them", href: "/admin/leads?group=good" }],
      later: 1,
    });
  }

  const noAddress = leads
    .filter((l) => l.status === "no_contact")
    .map((l) => ({ l, chance: START.addressFound * payChance(l) }))
    .sort((a, b) => b.chance - a.chance)
    .slice(0, 3);
  for (const { l, chance } of noAddress) {
    const because = replyReasons(model, leadRow(facts(l)));
    advice.push({
      key: `address:${l.id}`,
      title: `Find an address for ${l.company}`,
      why: [l.score == null ? null : `Fit ${l.score}`, ...because].filter(Boolean).join(" · ") || "A good fit with no address",
      expected: chance * clientWorth(book),
      chance,
      moves: [{ type: "link", label: "Open company", href: `/admin/leads/${l.id}` }],
      later: 14,
    });
  }

  // Steps with no price, most pressing first.
  if (aiHealth && !aiHealth.ok && aiProvider() === "claude") {
    advice.push({
      key: "ai",
      title: "Fix the Claude key",
      why: aiHealth.message,
      expected: null,
      chance: null,
      moves: [{ type: "link", label: aiHealth.link ? "Fix it" : "Open Vercel", href: aiHealth.link ?? VERCEL_ENV, out: true }],
      later: 1,
    });
  }
  if (counts.failed) {
    advice.push({
      key: "failed",
      title: `${plural(counts.failed, "email")} failed`,
      why: "Gmail refused to send",
      expected: null,
      chance: null,
      moves: [{ type: "link", label: "See what failed", href: "/admin/outbox?tab=failed" }],
      later: 2,
    });
  }
  const lookedAgo = discovered ? (now - discovered) / DAY : null;
  if ((!lined.length && !counts.unread) || lookedAgo == null || lookedAgo > 1.1) {
    advice.push({
      key: "look",
      title: "Look for new companies",
      why: !lined.length && !counts.unread ? "Nothing is lined up to send" : lookedAgo == null ? "It hasn’t looked yet" : `Last looked ${Math.round(lookedAgo)}d ago`,
      expected: null,
      chance: null,
      moves: [{ type: "do", label: "Look now", busy: "Looking… this can take a few minutes", run: "check-now" }],
      later: 1,
    });
  }
  if (counts.hidden) {
    advice.push({
      key: "publish",
      title: `Publish ${plural(counts.hidden, "hidden testimonial")}`,
      why: "Saved, not on the site",
      expected: null,
      chance: null,
      moves: [{ type: "link", label: "Open testimonials", href: "/admin/testimonials" }],
      later: 14,
    });
  }
  const quoted = (name: string) => voices.some((v) => [v.name, v.company].some((s) => s && (s.includes(name) || name.includes(s))));
  for (const c of everyone.filter((c) => c.email && !quoted(c.name.toLowerCase())).slice(0, 3)) {
    advice.push({
      key: `quote:${c.key}`,
      title: `Ask ${c.name} for a testimonial`,
      why: "Paid, and nothing from them is on the site",
      expected: null,
      chance: null,
      moves: [{ type: "link", label: "Email them", href: `mailto:${encodeURIComponent(c.email ?? "")}`, out: true }],
      later: 30,
    });
  }

  const hidden = later ?? {};
  const open = advice.filter((a) => !(hidden[a.key] > now));
  // Priced steps first, by expected money and what waiting would cost; unpriced ones keep the order above.
  const priced = open.filter((a) => a.expected != null).sort((a, b) => order(b.expected ?? 0, b.fades) - order(a.expected ?? 0, a.fades));
  return {
    advice: [...priced, ...open.filter((a) => a.expected == null)],
    money,
    learned: {
      emailed: model.examples,
      replies: model.replies,
      enquiriesClosed: closed.length,
      enquiriesWon: closed.filter((e) => e.won).length,
      clients: everyone.length,
    },
    book,
    model,
    outcomes,
    evidence,
  };
}

/** Hides a step for `forDays`; expired entries are dropped on the way. */
export async function later(key: string, forDays: number, now = Date.now()) {
  const saved = (await getState<Record<string, number>>("advisor:later")) ?? {};
  const kept = Object.fromEntries(Object.entries(saved).filter(([, until]) => until > now));
  kept[key] = now + Math.max(1, Math.min(90, forDays)) * DAY;
  await setState("advisor:later", kept);
}

