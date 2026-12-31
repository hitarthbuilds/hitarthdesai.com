"use client";

import { usePathname } from "next/navigation";

/**
 * When the home page is rebuilt on the server after a change (a testimonial published, the hourly
 * refresh), the server is told its path is "/index" while the browser says "/". Anything drawn from
 * the raw path then differs between the two, React throws the server's page away and redraws it,
 * and the classes the boot script put on <html> go with it. So the path is always read through here.
 */
export const cleanPath = (path: string | null | undefined) => (path ?? "/").replace(/\/index$/, "") || "/";

/** The path of the page being shown, the same on the server and in the browser. */
export const usePath = () => cleanPath(usePathname());
