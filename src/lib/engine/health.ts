import "server-only";
import { createHash } from "node:crypto";
import { getState, setState } from "./settings";

/**
 * Whether Gmail and the AI worked the last time the engine used them, so the dashboard can say
 * "Gmail didn't accept the app password" instead of the problem showing up only as missing emails.
 */
export type Service = "ai" | "gmail";
export type Health = {
  ok: boolean;
  message: string;
  link?: string;
  at: number;
  /** Short hash of the credentials that failed, so a new password or key is tried straight away. */
  key?: string;
};

/** Long enough to stop hammering a service with credentials it has already refused. */
const BACK_OFF_MS = 6 * 3_600_000;

export const getHealth = (service: Service) => getState<Health>(`health:${service}`);

export async function reportHealth(service: Service, ok: boolean, message = "", extra: { link?: string; key?: string } = {}) {
  await setState(`health:${service}`, { ok, message, at: Date.now(), ...extra } satisfies Health);
}

/** A 48-bit hash: enough to notice the value changed, far too short to recover it. */
export const fingerprint = (value: string) => createHash("sha256").update(value).digest("hex").slice(0, 12);

/** True while the same credentials failed to sign in within the last few hours. */
export async function stillRefused(service: Service, key: string) {
  const health = await getHealth(service);
  return !!health && !health.ok && health.key === key && Date.now() - health.at < BACK_OFF_MS;
}

/** Gmail errors that mean the sign-in itself is wrong, worded for the dashboard. */
export function gmailProblem(error: unknown) {
  const e = error as { code?: string; responseCode?: number; authenticationFailed?: boolean; message?: string; response?: string };
  const text = `${e?.message ?? ""} ${e?.response ?? ""}`;
  if (
    e?.code === "EAUTH" ||
    e?.responseCode === 535 ||
    e?.authenticationFailed ||
    /AUTHENTICATIONFAILED|Invalid credentials|Username and Password not accepted|Application-specific password required/i.test(text)
  ) {
    return "Gmail didn’t accept the app password. Create a new one at myaccount.google.com/apppasswords and replace GMAIL_APP_PASSWORD in Vercel.";
  }
  return null;
}
