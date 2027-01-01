import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const metadata: Metadata = { title: "Page not found", robots: { index: false, follow: true } };

/*
  The site has two documents (this one, and the admin panel's), so there is no single root layout for
  Next to draw a 404 in. This catches every address nothing else matches and hands it to not-found.tsx,
  inside the site's own shell.
*/
export default function Lost() {
  notFound();
}
