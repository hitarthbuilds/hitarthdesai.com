import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/engine/tokens";

/** Every /admin page needs a valid session cookie; anything else goes to the login page. */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === "/admin/login") return NextResponse.next();

  let ok = false;
  try {
    ok = verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value);
  } catch {
    ok = false; // ENGINE_SECRET missing: treat as signed out.
  }
  if (ok) return NextResponse.next();
  return NextResponse.redirect(new URL("/admin/login", request.url));
}

export const config = {
  matcher: ["/admin", "/admin/:path*"],
};
