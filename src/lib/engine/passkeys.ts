import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { PROFILE } from "@/content/profile";
import { q } from "./db";
import { SESSION_COOKIE, SESSION_DAYS, createSessionToken, sessionKey } from "./tokens";

/**
 * Signing in to the admin panel with a passkey, and nothing else. At most two passkeys exist (say
 * a laptop and a phone). The first is created with the setup code, ADMIN_PASSWORD in Vercel, which
 * stops working the moment a passkey exists; the second is added from Settings by someone already
 * signed in. If both are ever lost, delete the rows of the `passkeys` table in Neon and the setup
 * code works again.
 */
export const MAX_PASSKEYS = 2;
const CHALLENGE_MINUTES = 5;

export type Passkey = { id: string; name: string; synced: boolean; created_at: string; used_at: string | null };
export type Result = { ok: true } | { ok: false; error: string };
type Stored = { id: string; public_key: string; counter: string; transports: string[] };

/**
 * The site a passkey belongs to. On the live site this is fixed, never read from the request, so a
 * request that lies about its host can't change what is being verified. Away from Vercel, localhost
 * is allowed so the panel can be run on a development machine.
 */
async function site() {
  const host = (await headers()).get("host") ?? "";
  if (!process.env.VERCEL && /^localhost(:\d+)?$/.test(host)) return { rpID: "localhost", origins: [`http://${host}`] };
  const rpID = new URL(PROFILE.url).hostname.replace(/^www\./, "");
  return { rpID, origins: [`https://${rpID}`, `https://www.${rpID}`] };
}

/**
 * The passkey this browser is signed in with, or null. A session is good while its cookie is
 * genuine and unexpired and the passkey that opened it is still one of the panel's: removing a
 * passkey signs out every browser that came in with it.
 */
export async function sessionPasskey() {
  let key: string | null = null;
  try {
    key = sessionKey((await cookies()).get(SESSION_COOKIE)?.value);
  } catch {
    return null; // ENGINE_SECRET missing
  }
  if (!key) return null;
  const rows = await q(`select 1 from passkeys where id = $1`, [key]);
  return rows.length ? key : null;
}

async function startSession(passkey: string) {
  (await cookies()).set(SESSION_COOKIE, createSessionToken(passkey), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: SESSION_DAYS * 86_400,
  });
}

const setupProblem = () =>
  !process.env.ENGINE_SECRET || process.env.ENGINE_SECRET.length < 32
    ? "ENGINE_SECRET isn't set in Vercel yet (32+ characters)."
    : !process.env.ADMIN_PASSWORD || process.env.ADMIN_PASSWORD.length < 12
      ? "ADMIN_PASSWORD isn't set in Vercel yet (12+ characters). It is the setup code for the first passkey."
      : null;

/** Ten failures in 15 minutes stop every attempt for a while. */
async function lockedOut() {
  const [{ count }] = await q<{ count: number }>(`select count(*)::int as count from login_failures where at > now() - interval '15 minutes'`);
  return count >= 10;
}
async function failed() {
  await q(`insert into login_failures default values`);
  await q(`delete from login_failures where at < now() - interval '1 day'`);
  await new Promise((r) => setTimeout(r, 800));
}

export async function passkeyCount() {
  const [{ n }] = await q<{ n: number }>(`select count(*)::int as n from passkeys`);
  return n;
}

export const listPasskeys = () => q<Passkey>(`select id, name, synced, created_at, used_at from passkeys order by created_at`);

/** Each challenge is kept until it is answered or five minutes pass, and can be answered once. */
async function remember(challenge: string, kind: "signin" | "enrol") {
  await q(`delete from auth_challenges where expires < now()`);
  await q(`insert into auth_challenges (challenge, kind, expires) values ($1, $2, now() + make_interval(mins => $3))`, [challenge, kind, CHALLENGE_MINUTES]);
}
const answer = (kind: "signin" | "enrol") => async (challenge: string) =>
  (await q(`delete from auth_challenges where challenge = $1 and kind = $2 and expires > now() returning challenge`, [challenge, kind])).length === 1;

/** Who may create a passkey: someone signed in, or, while none exists at all, whoever has the setup code. */
async function mayEnrol(code: string): Promise<string | null> {
  const problem = setupProblem();
  if (problem) return problem;
  const count = await passkeyCount();
  if (count >= MAX_PASSKEYS) return `There are already ${MAX_PASSKEYS} passkeys. Remove one in Settings first.`;
  if (await sessionPasskey()) return null;
  if (count > 0) return "Sign in with your passkey, then add the second one in Settings.";
  if (await lockedOut()) return "Too many attempts. Try again in 15 minutes.";
  const hash = (s: string) => createHash("sha256").update(s).digest();
  if (!timingSafeEqual(hash(code), hash(process.env.ADMIN_PASSWORD ?? ""))) {
    await failed();
    return "Wrong setup code.";
  }
  return null;
}

/** A name for the passkey list, from the browser that made it. */
function deviceName(agent: string) {
  const device = /iPhone/.test(agent) ? "iPhone" : /iPad/.test(agent) ? "iPad" : /Android/.test(agent) ? "Android" : /Mac OS X|Macintosh/.test(agent) ? "Mac" : /Windows/.test(agent) ? "Windows" : /Linux/.test(agent) ? "Linux" : "Device";
  const browser = /Edg\//.test(agent) ? "Edge" : /Firefox\//.test(agent) ? "Firefox" : /Chrome\//.test(agent) ? "Chrome" : /Safari\//.test(agent) ? "Safari" : "";
  return [device, browser].filter(Boolean).join(" · ");
}

export async function enrolOptions(code: string) {
  const refused = await mayEnrol(code);
  if (refused) return { ok: false as const, error: refused };
  const { rpID } = await site();
  const existing = await q<Stored>(`select id, transports from passkeys`);
  const options = await generateRegistrationOptions({
    rpName: "hitarthdesai.com admin",
    rpID,
    userName: PROFILE.name,
    // One fixed user: a second passkey made on the same device replaces the first instead of piling up.
    userID: new TextEncoder().encode("hd-admin") as Uint8Array<ArrayBuffer>,
    attestationType: "none",
    excludeCredentials: existing.map((p) => ({ id: p.id, transports: p.transports })),
    authenticatorSelection: { residentKey: "required", userVerification: "required" },
  });
  await remember(options.challenge, "enrol");
  return { ok: true as const, options };
}

export async function enrolVerify(response: RegistrationResponseJSON, code: string): Promise<Result> {
  const refused = await mayEnrol(code);
  if (refused) return { ok: false, error: refused };
  const { rpID, origins } = await site();
  let id: string;
  try {
    const result = await verifyRegistrationResponse({ response, expectedChallenge: answer("enrol"), expectedOrigin: origins, expectedRPID: rpID, requireUserVerification: true });
    if (!result.verified) return { ok: false, error: "That passkey couldn’t be checked. Try again." };
    const { credential, credentialBackedUp } = result.registrationInfo;
    const saved = await q(
      `insert into passkeys (id, public_key, counter, transports, name, synced)
       select $1, $2, $3, $4::text[], $5, $6 where (select count(*) from passkeys) < $7
       on conflict (id) do nothing
       returning id`,
      [
        credential.id,
        Buffer.from(credential.publicKey).toString("base64url"),
        credential.counter,
        credential.transports ?? [],
        deviceName((await headers()).get("user-agent") ?? ""),
        credentialBackedUp,
        MAX_PASSKEYS,
      ],
    );
    if (!saved.length) return { ok: false, error: `There are already ${MAX_PASSKEYS} passkeys.` };
    id = credential.id;
  } catch (error) {
    console.error("[passkey] enrol", error);
    return { ok: false, error: "That passkey couldn’t be checked. Try again." };
  }
  // Someone adding a second passkey from Settings stays on the session they already have.
  if (!(await sessionPasskey())) await startSession(id);
  return { ok: true };
}

export async function signInOptions() {
  const problem = setupProblem();
  if (problem) return { ok: false as const, error: problem };
  if (!(await passkeyCount())) return { ok: false as const, error: "No passkey is set up yet." };
  if (await lockedOut()) return { ok: false as const, error: "Too many attempts. Try again in 15 minutes." };
  const { rpID } = await site();
  // No list of allowed passkeys: the browser offers the ones it holds for this site, and nothing about them is told to a stranger.
  const options = await generateAuthenticationOptions({ rpID, userVerification: "required" });
  await remember(options.challenge, "signin");
  return { ok: true as const, options };
}

export async function signInVerify(response: AuthenticationResponseJSON): Promise<Result> {
  if (await lockedOut()) return { ok: false, error: "Too many attempts. Try again in 15 minutes." };
  const { rpID, origins } = await site();
  const [stored] = await q<Stored>(`select id, public_key, counter, transports from passkeys where id = $1`, [String(response?.id ?? "")]);
  try {
    if (!stored) throw new Error("unknown passkey");
    const result = await verifyAuthenticationResponse({
      response,
      expectedChallenge: answer("signin"),
      expectedOrigin: origins,
      expectedRPID: rpID,
      requireUserVerification: true,
      credential: { id: stored.id, publicKey: new Uint8Array(Buffer.from(stored.public_key, "base64url")), counter: Number(stored.counter), transports: stored.transports as never },
    });
    if (!result.verified) throw new Error("not verified");
    await q(`update passkeys set counter = $2, used_at = now() where id = $1`, [stored.id, result.authenticationInfo.newCounter]);
  } catch (error) {
    console.error("[passkey] sign-in", error instanceof Error ? error.message : error);
    await failed();
    return { ok: false, error: "That passkey isn’t one of this panel’s." };
  }
  await startSession(stored.id);
  return { ok: true };
}

/** Removes a passkey, but never the last one: that would leave no way in. Browsers signed in with it are signed out. */
export async function removePasskey(id: string): Promise<Result> {
  const rows = await q(`delete from passkeys where id = $1 and (select count(*) from passkeys) > 1 returning id`, [id]);
  return rows.length ? { ok: true } : { ok: false, error: "That is the only passkey. Add another before removing it." };
}
