import type { Metadata, Viewport } from "next";
import { Hanken_Grotesk, JetBrains_Mono, Unbounded } from "next/font/google";

// The admin panel and the unsubscribe page. They share nothing with the public site but the domain
// and its three typefaces: this is their own document, so moving between the two is a full page load.
// Unbounded is the display face, Hanken Grotesk the reading text, JetBrains Mono the labels, under the
// same variable names the site's layout gives them. src/styles/admin.css turns them into --display,
// --sans and --mono, and carries its own reset: nothing from the site's stylesheets is loaded here.
// latin-ext is loaded for the rupee sign.
const display = Unbounded({ subsets: ["latin", "latin-ext"], variable: "--f-disp", display: "swap" });
const sans = Hanken_Grotesk({ subsets: ["latin", "latin-ext"], variable: "--f-sans", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin", "latin-ext"], variable: "--f-mono", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s · Admin" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#0a0a0a" };

export default function EngineLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable} ${mono.variable}`} suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
