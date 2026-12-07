import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { q } from "./db";
import { SESSION_COOKIE, SESSION_DAYS, createSessionToken, verifySessionToken } from "./tokens";

/** Pages and server actions call this first; the proxy checks the same cookie before them. */
export async function requireAdmin() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!verifySessionToken(token)) redirect("/admin/login");
}

export type LoginResult = { ok: true } | { ok: false; error: string };

/** Checks the password against ADMIN_PASSWORD; 10 failures in 15 minutes lock logins for a while. */
export async function login(password: string): Promise<LoginResult> {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected || expected.length < 12) {
    return { ok: false, error: "ADMIN_PASSWORD isn't set in Vercel yet (12+ characters)." };
  }
  if (!process.env.ENGINE_SECRET || process.env.ENGINE_SECRET.length < 32) {
    return { ok: false, error: "ENGINE_SECRET isn't set in Vercel yet (32+ characters)." };
  }
  const [{ count }] = await q<{ count: number }>(
    `select count(*)::int as count from login_failures where at > now() - interval '15 minutes'`,
  );
  if (count >= 10) return { ok: false, error: "Too many attempts. Try again in 15 minutes." };

  const hash = (s: string) => createHash("sha256").update(s).digest();
  if (!timingSafeEqual(hash(password), hash(expected))) {
    await q(`insert into login_failures default values`);
    await q(`delete from login_failures where at < now() - interval '1 day'`);
    await new Promise((r) => setTimeout(r, 800));
    return { ok: false, error: "Wrong password." };
  }

  (await cookies()).set(SESSION_COOKIE, createSessionToken(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: SESSION_DAYS * 86_400,
  });
  return { ok: true };
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
}
