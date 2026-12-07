import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * HMAC signing for the admin session cookie and the unsubscribe links. ENGINE_SECRET is a random
 * value set in Vercel; changing it signs everyone out and invalidates links already sent.
 */
function secret() {
  const value = process.env.ENGINE_SECRET;
  if (!value || value.length < 32) throw new Error("ENGINE_SECRET is not set (32+ characters)");
  return value;
}

const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64url");
const unb64 = (s: string) => Buffer.from(s, "base64url").toString("utf8");

function sign(purpose: string, payload: string) {
  return createHmac("sha256", secret()).update(`${purpose}:${payload}`).digest("base64url");
}

function same(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export const SESSION_COOKIE = "hd_admin";
export const SESSION_DAYS = 14;

export function createSessionToken() {
  const payload = b64(JSON.stringify({ exp: Date.now() + SESSION_DAYS * 86_400_000 }));
  return `${payload}.${sign("session", payload)}`;
}

export function verifySessionToken(token: string | undefined) {
  if (!token) return false;
  const [payload, mac] = token.split(".");
  if (!payload || !mac || !same(mac, sign("session", payload))) return false;
  try {
    return (JSON.parse(unb64(payload)) as { exp: number }).exp > Date.now();
  } catch {
    return false;
  }
}

export function unsubscribeToken(email: string) {
  const payload = b64(email.toLowerCase());
  return `${payload}.${sign("unsubscribe", payload).slice(0, 22)}`;
}

/** The email address an unsubscribe token was issued for, or null if it was tampered with. */
export function readUnsubscribeToken(token: string | null | undefined) {
  if (!token) return null;
  const [payload, mac] = token.split(".");
  if (!payload || !mac || !same(mac, sign("unsubscribe", payload).slice(0, 22))) return null;
  return unb64(payload);
}
