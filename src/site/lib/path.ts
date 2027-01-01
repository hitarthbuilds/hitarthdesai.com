"use client";

import { usePathname } from "next/navigation";

/**
 * The path of the page on screen. Read it through this, not through usePathname.
 *
 * Vercel refreshes the home page every hour and whenever a testimonial is published, and on that
 * refresh the server is told the path is "/index". Anything drawn from the raw path then differs
 * between the refreshed page and the browser: links carry "/index", and a difference in what is
 * drawn makes React throw the page away and start again, which is how the old site lost all of its
 * motion (31 December 2026). "/index" is the home page, so it is read as "/".
 */
export function usePath() {
  const path = usePathname() ?? "/";
  return path === "/index" ? "/" : path;
}
