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

/** The AI's 0–100 fit score, in words. */
export function FitPill({ score }: { score: number | null }) {
  if (score == null) return <span className="muted">–</span>;
  const [label, tone] = score >= 80 ? ["Strong fit", "pill-good"] : score >= 60 ? ["Possible fit", "pill-warn"] : ["Weak fit", ""];
  return (
    <span className={`pill ${tone}`} title={`The AI scored this ${score} out of 100`}>
      {label} · {score}
    </span>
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
