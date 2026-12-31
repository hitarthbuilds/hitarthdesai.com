"use client";

import { useLayoutEffect } from "react";

declare global {
  interface Window {
    __hdBoot?: string[];
  }
}

/**
 * Keeps the classes the boot script put on <html> (scripted, scroll motion on, opening screen or
 * not). If the server's page and the browser's ever disagree, React redraws the whole document and
 * resets <html> to what the layout wrote, which would silently drop every scroll-driven section
 * back to its plain no-script form. This runs before any other effect and puts them back.
 */
export function BootGuard() {
  useLayoutEffect(() => {
    const classes = document.documentElement.classList;
    for (const name of window.__hdBoot ?? []) if (!classes.contains(name)) classes.add(name);
    window.__hdBoot = [];
  }, []);
  return null;
}
