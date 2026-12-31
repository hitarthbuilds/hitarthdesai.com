import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { sessionPasskey } from "./passkeys";
import { SESSION_COOKIE } from "./tokens";

/**
 * Pages and server actions call this first. The proxy has already checked that the cookie is
 * genuine; this also checks that the passkey it was issued to hasn't been removed since. The
 * cookie is only ever set by a passkey sign-in (passkeys.ts).
 */
export async function requireAdmin() {
  if (!(await sessionPasskey())) redirect("/admin/login");
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
}
