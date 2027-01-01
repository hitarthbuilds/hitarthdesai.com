import type { Money } from "@/lib/advisor";
import { LEAD_STATUSES, type LeadStatus } from "@/lib/engine/store";

/** Small pieces shared by the admin pages. */
const TONE: Partial<Record<LeadStatus, string>> = {
  ready: "pill-info",
  queued: "pill-info",
  no_contact: "pill-warn",
  contacted: "pill-good",
  replied: "pill-good",
  error: "pill-bad",
  bounced: "pill-bad",
  unsubscribed: "pill-bad",
  suppressed: "pill-bad",
};

export function StatusPill({ status }: { status: string }) {
  const label = LEAD_STATUSES[status as LeadStatus] ?? status;
  return <span className={`pill ${TONE[status as LeadStatus] ?? ""}`}>{label}</span>;
}

/** Whether an address can receive email (see lib/engine/verify.ts). */
export function MailCheck({ state, note }: { state: string | null | undefined; note?: string | null }) {
  if (state !== "ok" && state !== "bad") return null;
  return (
    <span className={`mailcheck ${state}`} title={note ?? undefined}>
      {state === "ok" ? "✓ receives email" : "✗ doesn’t work"}
    </span>
  );
}

/** A coloured tile with a name's first letters, so a row is found by eye before it's read. */
export function Avatar({ name, big }: { name: string; big?: boolean }) {
  const words = name.split(/\s+/).map((w) => w.match(/[\p{L}\p{N}]/u)?.[0]).filter(Boolean);
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + (ch.codePointAt(0) ?? 0)) % 9973;
  return (
    <span className={big ? "av av-big" : "av"} data-t={hash % 5} aria-hidden="true">
      {((words[0] ?? "?") + (words[1] ?? "")).toUpperCase()}
    </span>
  );
}

/** The AI's 0–100 fit score as a ring that fills with it. */
export function Score({ score, big }: { score: number | null; big?: boolean }) {
  const tone = score == null ? "none" : score >= 80 ? "good" : score >= 60 ? "warn" : "low";
  return (
    <span
      className={big ? "score score-big" : "score"}
      data-tone={tone}
      style={{ "--v": score ?? 0 } as React.CSSProperties}
      title={score == null ? "The AI hasn’t read this post yet" : `The AI scored this ${score} out of 100`}
    >
      {score ?? "–"}
    </span>
  );
}

/** This month's income against the goal, and how much of it is on retainer. */
export function Goal({ money }: { money: Money }) {
  const pct = Math.max(0, Math.min(100, (money.month / money.goal) * 100));
  const arc = "M10 62 A50 50 0 0 1 110 62";
  return (
    <aside className="goal-card" aria-label="Income this month">
      <svg viewBox="0 0 120 70" className="goal-arc" aria-hidden="true">
        <path d={arc} pathLength={100} className="goal-track" />
        {pct > 0 && <path d={arc} pathLength={100} className="goal-fill" strokeDasharray={`${Math.max(pct, 1.5)} 100`} />}
      </svg>
      <p className="goal-num">
        <b>{rupees(money.month)}</b>
        <span>
          of {rupees(money.goal)} · {Math.round(pct)}%
        </span>
      </p>
      <dl className="goal-facts">
        <div>
          <dt>On retainer</dt>
          <dd>{rupees(money.retainers)}</dd>
        </div>
        <div title={`At ${rupees(money.usualRetainer)} a month each`}>
          <dt>Retainers to go</dt>
          <dd>{money.retainersToGo}</dd>
        </div>
      </dl>
    </aside>
  );
}


/** Message passed back by server actions as ?ok= or ?err=. */
export function Flash({ ok, err }: { ok?: string; err?: string }) {
  if (err) return <div className="notice notice-bad">{err}</div>;
  if (ok) return <div className="notice notice-ok">{ok}</div>;
  return null;
}

const IST: Intl.DateTimeFormatOptions = { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true };

/** Dates are shown in India time, where the panel is used. */
export function when(value: string | Date | null | undefined) {
  if (!value) return "–";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "–";
  return date.toLocaleString("en-IN", IST);
}

export function ago(value: string | Date | null | undefined) {
  if (!value) return "–";
  const ms = Date.now() - new Date(value).getTime();
  if (!Number.isFinite(ms)) return "–";
  const abs = Math.abs(ms);
  if (abs < 60_000) return ms < 0 ? "in a moment" : "just now";
  const [n, unit] =
    abs < 3_600_000 ? [Math.round(abs / 60_000), "min"] : abs < 86_400_000 ? [Math.round(abs / 3_600_000), "hour"] : [Math.round(abs / 86_400_000), "day"];
  const text = `${n} ${unit}${n === 1 || unit === "min" ? "" : "s"}`;
  return ms < 0 ? `in ${text}` : `${text} ago`;
}

export const rupees = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

/** "18:30" India time for a whole UTC hour. */
export function istHour(utc: number) {
  const minutes = (((utc * 60 + 330) % 1440) + 1440) % 1440;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${((h + 11) % 12) + 1}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "am" : "pm"}`;
}
