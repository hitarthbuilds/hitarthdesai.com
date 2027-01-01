import "server-only";
import { clientKey } from "@/lib/advisor";
import { BOARDS, kindOf } from "@/lib/advisor/model";
import { q } from "@/lib/engine/db";
import { getSettings } from "@/lib/engine/settings";

/**
 * The numbers behind /admin/analytics that come from the panel's own database: how outreach
 * converts step by step and for which kinds of company, what happens to enquiries from the site,
 * and where the income comes from. Nothing here is estimated; it is all counted.
 */
export const PERIODS = [30, 90, 365] as const;
export type Period = (typeof PERIODS)[number];

const DAY = 86_400_000;
const month = (at: number | Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit" }).format(at);
const median = (list: number[]) => {
  if (!list.length) return null;
  const sorted = [...list].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

// ── Outreach ────────────────────────────────────────────────────────────────

export type Step = { label: string; n: number };
export type SourceRow = { source: string; found: number; fit: number; emailed: number; replied: number; paid: number; revenue: number };
/** One way of splitting the emailed companies, with how many of each kind answered. */
export type Cut = { title: string; rows: { name: string; emailed: number; replied: number }[] };
export type Finding = { text: string; label: string; href: string };
export type Outreach = {
  days: Period;
  funnel: Step[];
  sources: SourceRow[];
  /** Counted only among companies that have had 14 days to answer, the same rule the reply model learns by (src/lib/advisor/index.ts). An email that bounced reached no one, so its company is left out. */
  settled: { emailed: number; replied: number };
  cuts: Cut[];
  /** Replies by how many emails it took. */
  after: { emails: number; replied: number }[];
  mail: { sent: number; failed: number; bounced: number; unsubscribed: number };
  enquiries: {
    total: number;
    answered: number;
    open: number;
    won: number;
    lost: number;
    revenue: number;
    /** Hours between an enquiry arriving and being marked answered, at the middle of the list. */
    hoursToAnswer: number | null;
    pages: { name: string; n: number; won: number }[];
    countries: { name: string; n: number; won: number }[];
  };
  findings: Finding[];
};

type SourceCount = SourceRow & { read: number; addressed: number };
type Emailed = { role: string | null; score: number | null; email_check: string | null; status: string; first_sent: string; sent: number; paid: boolean };
type EnquiryRow = { page: string | null; country: string | null; done: boolean; lost: boolean; created_at: string; answered_at: string | null; paid: number };

/** The buttons that lead to the contact form, by the label each one sends along (see the `from` links across the site). The older labels are kept for enquiries sent before the site was rebuilt. */
const BUTTONS: Record<string, string> = {
  hero: "Home · the opening screen",
  quote: "Pricing · sent a built quote",
  pitch: "Home · the red pitch",
  process: "Home · the process section",
  creed: "Home · the dark chapter",
  work: "Work · the pitch",
  services: "Services · the process section",
  about: "About",
};
/** Where an enquiry began, in words: the page they were reading, or the button they pressed. */
export function origin(page: string | null) {
  if (!page) return "Went straight to Contact";
  if (page === "/") return "Home";
  if (page.startsWith("/")) return page;
  const [kind, detail = ""] = page.split(":");
  if (kind === "brief") return "Plans · built a brief";
  if (kind === "plan") return `Pricing · ${detail.replace(/-/g, " ") || "a plan"}`;
  if (kind === "hire") return `Hire · ${detail.split(";")[0].replace(/-/g, " ") || "the index"}`;
  if (kind === "cost") return `Cost guide · ${detail.split(";")[0].replace(/-/g, " ") || "a guide"}`;
  if (kind === "service") return `${detail === "ai-systems" ? "Systems" : "Services"} · ${detail.replace(/-/g, " ") || "a service"}`;
  return BUTTONS[kind] ?? kind;
}


const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export async function getOutreach(days: Period, now = Date.now()): Promise<Outreach> {
  const settings = await getSettings();
  const [sources, emailed, [mail], enquiries, [waiting]] = await Promise.all([
    q<SourceCount>(
      `select l.source,
              count(*)::int as found,
              count(*) filter (where l.score is not null)::int as read,
              count(*) filter (where s.first_sent is not null or (l.score >= $2 and l.status not in ('filtered', 'duplicate', 'low_fit')))::int as fit,
              count(*) filter (where l.contact_email is not null and (s.first_sent is not null or (l.score >= $2 and l.status not in ('filtered', 'duplicate', 'low_fit'))))::int as addressed,
              count(*) filter (where s.first_sent is not null)::int as emailed,
              count(*) filter (where s.first_sent is not null and (l.status = 'replied' or p.paid > 0))::int as replied,
              count(*) filter (where p.paid > 0)::int as paid,
              coalesce(sum(p.paid), 0)::float8 as revenue
       from leads l
       left join lateral (select min(e.sent_at) as first_sent from emails e where e.lead_id = l.id and e.status = 'sent') s on true
       left join lateral (select sum(amount) as paid from payments where lead_id = l.id) p on true
       where l.created_at > now() - make_interval(days => $1)
       group by l.source
       order by emailed desc, found desc`,
      [days, settings.minScore],
    ),
    q<Emailed>(
      `select l.role, l.score, l.email_check, l.status, s.first_sent, s.sent, exists (select 1 from payments p where p.lead_id = l.id) as paid
       from leads l
       join lateral (select min(e.sent_at) as first_sent, count(*)::int as sent from emails e where e.lead_id = l.id and e.status = 'sent') s on s.first_sent is not null
       where l.created_at > now() - make_interval(days => $1)
       limit 5000`,
      [days],
    ),
    q<{ sent: number; failed: number; bounced: number; unsubscribed: number }>(
      `select (select count(*)::int from emails where status = 'sent' and sent_at > now() - make_interval(days => $1)) as sent,
              (select count(*)::int from emails where status = 'failed' and created_at > now() - make_interval(days => $1)) as failed,
              (select count(*)::int from leads where status in ('bounced', 'bad_email') and updated_at > now() - make_interval(days => $1)) as bounced,
              (select count(*)::int from leads where status = 'unsubscribed' and updated_at > now() - make_interval(days => $1)) as unsubscribed`,
      [days],
    ),
    q<EnquiryRow>(
      `select e.page, e.country, e.done, e.lost, e.created_at, e.answered_at, coalesce((select sum(amount) from payments p where p.enquiry_id = e.id), 0)::float8 as paid
       from enquiries e
       where e.created_at > now() - make_interval(days => $1)
       limit 2000`,
      [days],
    ),
    q<{ no_address: number; open_enquiries: number }>(
      `select (select count(*)::int from leads where status = 'no_contact') as no_address, (select count(*)::int from enquiries where not done and not lost) as open_enquiries`,
    ),
  ]);

  const sum = (key: keyof SourceCount) => sources.reduce((total, row) => total + Number(row[key]), 0);
  const funnel: Step[] = [
    { label: "Posts found", n: sum("found") },
    { label: "Read by the AI", n: sum("read") },
    { label: "Good fits", n: sum("fit") },
    { label: "With an address", n: sum("addressed") },
    { label: "Emailed", n: sum("emailed") },
    { label: "Replied", n: sum("replied") },
    { label: "Paid", n: sum("paid") },
  ];

  // Rates are only fair among companies that have had time to answer. A quick reply waits its 14 days
  // like everyone else: counting it at once, and the silent only later, makes the rate look better than it is.
  const answered = (l: Emailed) => l.status === "replied" || l.paid;
  const settled = emailed.filter((l) => !["bounced", "bad_email"].includes(l.status) && now - new Date(l.first_sent).getTime() > 14 * DAY);
  const split = (title: string, name: (l: Emailed) => string | null, order?: string[]): Cut => {
    const groups = new Map<string, { emailed: number; replied: number }>();
    for (const l of settled) {
      const key = name(l);
      if (key == null) continue;
      const group = groups.get(key) ?? { emailed: 0, replied: 0 };
      group.emailed++;
      if (answered(l)) group.replied++;
      groups.set(key, group);
    }
    const rows = [...groups].map(([n, g]) => ({ name: n, ...g }));
    rows.sort(order ? (a, b) => order.indexOf(a.name) - order.indexOf(b.name) : (a, b) => b.emailed - a.emailed);
    return { title, rows };
  };
  const BANDS = ["90 to 100", "80 to 89", "70 to 79", "Under 70"];
  const weekday = (iso: string) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", weekday: "long" }).format(new Date(iso));
  const cuts: Cut[] = [
    split("By kind of job", (l) => {
      const kind = kindOf(l.role);
      return kind ? kind.replace(/^an? /, "").replace(/^./, (c) => c.toUpperCase()) : "Something else";
    }),
    split("By the AI’s fit score", (l) => (l.score == null ? null : l.score >= 90 ? BANDS[0] : l.score >= 80 ? BANDS[1] : l.score >= 70 ? BANDS[2] : BANDS[3]), BANDS),
    split("By the address", (l) => (l.email_check === "ok" ? "Checked, receives email" : "Not checked"), ["Checked, receives email", "Not checked"]),
    split("By the day the first email went", (l) => weekday(l.first_sent), WEEKDAYS),
  ];
  const after = [1, 2, 3].map((n) => ({ emails: n, replied: emailed.filter((l) => answered(l) && Math.min(l.sent, 3) === n).length }));

  const hours = enquiries.filter((e) => e.answered_at).map((e) => (new Date(e.answered_at!).getTime() - new Date(e.created_at).getTime()) / 3_600_000);
  const tally = (key: "page" | "country") => {
    const groups = new Map<string, { n: number; won: number }>();
    for (const e of enquiries) {
      const name = key === "page" ? origin(e.page) : e.country || "Unknown";
      const group = groups.get(name) ?? { n: 0, won: 0 };
      group.n++;
      if (e.paid > 0) group.won++;
      groups.set(name, group);
    }
    return [...groups].map(([name, g]) => ({ name, ...g })).sort((a, b) => b.n - a.n).slice(0, 6);
  };
  const enquiry = {
    total: enquiries.length,
    answered: enquiries.filter((e) => e.done).length,
    open: enquiries.filter((e) => !e.done && !e.lost).length,
    won: enquiries.filter((e) => e.paid > 0).length,
    lost: enquiries.filter((e) => e.lost).length,
    revenue: enquiries.reduce((total, e) => total + e.paid, 0),
    hoursToAnswer: median(hours),
    pages: tally("page"),
    countries: tally("country"),
  };

  // Only what can be acted on from the panel, and only when the numbers are large enough to mean it.
  const findings: Finding[] = [];
  const s = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  if (waiting.open_enquiries) findings.push({ text: `${s(waiting.open_enquiries, "enquiry is", "enquiries are")} waiting for an answer`, label: "Answer", href: "/admin" });
  if (waiting.no_address >= 3) findings.push({ text: `${s(waiting.no_address, "good fit has", "good fits have")} no address, so nothing was sent`, label: "Find addresses", href: "/admin/leads?group=good" });
  if (enquiry.hoursToAnswer != null && enquiry.hoursToAnswer > 24 && hours.length >= 3) {
    findings.push({ text: `Enquiries wait about ${Math.round(enquiry.hoursToAnswer)} hours for an answer`, label: "Open Next", href: "/admin" });
  }
  const low = cuts[1].rows.find((r) => r.name === BANDS[2]);
  const high = cuts[1].rows.filter((r) => r.name === BANDS[0] || r.name === BANDS[1]).reduce((t, r) => ({ emailed: t.emailed + r.emailed, replied: t.replied + r.replied }), { emailed: 0, replied: 0 });
  if (low && low.emailed >= 25 && high.emailed >= 25 && high.replied >= 3 && low.replied / low.emailed < 0.34 * (high.replied / high.emailed) && settings.minScore < 80) {
    findings.push({ text: `Fit scores of 70 to 79 answered ${low.replied} of ${low.emailed} times; 80 and over, ${high.replied} of ${high.emailed}`, label: "Raise the minimum", href: "/admin/settings#who" });
  }
  const tried = mail.sent + mail.failed;
  if (tried >= 20 && (mail.failed + mail.bounced) / tried > 0.08) {
    findings.push({ text: `${mail.failed + mail.bounced} of ${tried} emails failed or bounced`, label: "See what failed", href: "/admin/outbox?tab=failed" });
  }

  return {
    days,
    funnel,
    sources: sources.map(({ source, found, fit, emailed: sent, replied, paid, revenue }) => ({ source: BOARDS[source] ?? source, found, fit, emailed: sent, replied, paid, revenue })),
    settled: { emailed: settled.length, replied: settled.filter(answered).length },
    cuts,
    after,
    mail,
    enquiries: enquiry,
    findings,
  };
}

// ── Income ──────────────────────────────────────────────────────────────────

type PaymentRow = { lead_id: string | null; enquiry_id: string | null; client: string | null; amount: number; retainer: boolean; paid_at: string; who: string };
export type Income = {
  /** The last twelve calendar months (India time), oldest first. */
  months: { key: string; label: string; projects: number; retainers: number }[];
  /** All of it, ever. */
  total: number;
  clients: number;
  /** What a project usually pays, and how many that is from. */
  project: { n: number; mean: number | null };
  /** Retainers being paid now (a payment in the last 45 days), per month, and the same figure 90 days ago. */
  monthly: { now: number; clients: number; before: number; lapsed: number };
  /** Months until retainers alone reach the goal at the last 90 days' pace; null when they aren't growing. */
  monthsToGoal: number | null;
  goal: number;
  origins: { name: string; clients: number; revenue: number }[];
  top: { name: string; total: number; retainer: number | null; since: string }[];
};

export async function getIncome(now = Date.now()): Promise<Income> {
  const [settings, payments] = await Promise.all([
    getSettings(),
    q<PaymentRow>(
      `select p.lead_id, p.enquiry_id, p.client, p.amount, p.retainer, p.paid_at, coalesce(l.company, e.name, nullif(p.client, ''), 'A client') as who
       from payments p left join leads l on l.id = p.lead_id left join enquiries e on e.id = p.enquiry_id
       order by p.paid_at
       limit 5000`,
    ),
  ]);
  const at = (p: PaymentRow) => new Date(p.paid_at).getTime();

  const months = Array.from({ length: 12 }, (_, i) => {
    const [year, m] = month(now).split("-").map(Number);
    const date = new Date(Date.UTC(year, m - 1 - (11 - i), 1));
    return { key: date.toISOString().slice(0, 7), label: date.toLocaleDateString("en-IN", { timeZone: "UTC", month: "short", year: "2-digit" }), projects: 0, retainers: 0 };
  });
  const byMonth = new Map(months.map((m) => [m.key, m]));
  for (const p of payments) {
    const slot = byMonth.get(month(at(p)));
    if (slot) slot[p.retainer ? "retainers" : "projects"] += p.amount;
  }

  type Client = { name: string; total: number; first: number; origin: string; retainers: PaymentRow[] };
  const clients = new Map<string, Client>();
  for (const p of payments) {
    const key = clientKey(p);
    const client = clients.get(key) ?? { name: p.who, total: 0, first: at(p), origin: p.lead_id ? "Outreach emails" : p.enquiry_id ? "The site’s enquiry form" : "Added by hand", retainers: [] };
    client.total += p.amount;
    if (p.retainer) client.retainers.push(p);
    clients.set(key, client);
  }
  const everyone = [...clients.values()];

  /** Retainers in force at a moment: each client's latest retainer payment, if it was within 45 days before then. */
  const monthlyAt = (moment: number) => {
    let total = 0;
    let count = 0;
    for (const c of everyone) {
      const latest = c.retainers.filter((p) => at(p) <= moment).at(-1);
      if (latest && moment - at(latest) <= 45 * DAY) {
        total += latest.amount;
        count++;
      }
    }
    return { total, count };
  };
  const current = monthlyAt(now);
  const before = monthlyAt(now - 90 * DAY);
  const lapsed = everyone.filter((c) => {
    const latest = c.retainers.at(-1);
    return latest && now - at(latest) > 45 * DAY && now - at(latest) <= 150 * DAY;
  }).length;
  const growth = (current.total - before.total) / 3;
  const projects = payments.filter((p) => !p.retainer);

  const origins = new Map<string, { clients: number; revenue: number }>();
  for (const c of everyone) {
    const origin = origins.get(c.origin) ?? { clients: 0, revenue: 0 };
    origin.clients++;
    origin.revenue += c.total;
    origins.set(c.origin, origin);
  }

  return {
    months,
    total: payments.reduce((sum, p) => sum + p.amount, 0),
    clients: everyone.length,
    project: { n: projects.length, mean: projects.length ? projects.reduce((sum, p) => sum + p.amount, 0) / projects.length : null },
    monthly: { now: current.total, clients: current.count, before: before.total, lapsed },
    monthsToGoal: current.total >= settings.monthlyGoal ? 0 : growth > 0 ? Math.ceil((settings.monthlyGoal - current.total) / growth) : null,
    goal: settings.monthlyGoal,
    origins: [...origins].map(([name, o]) => ({ name, ...o })).sort((a, b) => b.revenue - a.revenue),
    top: [...everyone]
      .sort((a, b) => b.total - a.total)
      .slice(0, 8)
      .map((c) => ({ name: c.name, total: c.total, retainer: c.retainers.at(-1) && now - at(c.retainers.at(-1)!) <= 45 * DAY ? c.retainers.at(-1)!.amount : null, since: new Date(c.first).toISOString() })),
  };
}
