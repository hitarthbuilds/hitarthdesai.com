"use client";

import { usePathname } from "next/navigation";

/** Paths that are not part of the public portfolio: no analytics, smooth scrolling or custom cursor. */
export const isPrivatePath = (path: string) => /^\/(admin|unsubscribe)(\/|$)/.test(path);

/** Renders its children on portfolio pages only. */
export function SiteOnly({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return isPrivatePath(pathname ?? "/") ? null : children;
}
