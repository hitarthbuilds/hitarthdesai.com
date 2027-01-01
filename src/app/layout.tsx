import type { Metadata, Viewport } from "next";
import { Archivo, Bodoni_Moda, Geist, Geist_Mono, Newsreader } from "next/font/google";
import { PROFILE } from "@/content/profile";
import { IS_CANONICAL_HOST } from "@/lib/site";
import { BootGuard } from "@/components/BootGuard";
import { Motion } from "@/components/Motion";
import { Cursor } from "@/components/Cursor";
import { Mast } from "@/components/Mast";
import { Footer } from "@/components/Footer";
import { Transit } from "@/components/Transit";
import { Analytics } from "@/components/Analytics";
import { SiteOnly } from "@/components/SiteOnly";
import "@/styles/base.css";
import "@/styles/motion.css";
import "@/styles/shell.css";

// Archivo, heavy and narrow, is the display face (headlines, names, prices); Bodoni Moda, in italic,
// sets the one word of a headline that is meant to be heard differently; Newsreader sets the quoted
// lines; Geist sets the reading text and the small spaced labels; Geist Mono is kept for code.
// The files in src/fonts feed the OG cards.
const display = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-display", display: "swap" });
const flair = Bodoni_Moda({ subsets: ["latin"], style: ["italic"], axes: ["opsz"], variable: "--font-flair", display: "swap" });
const sans = Geist({ subsets: ["latin"], variable: "--font-sans", display: "swap" });
const serif = Newsreader({ subsets: ["latin"], style: ["normal", "italic"], variable: "--font-serif", display: "swap" });
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-mono", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(PROFILE.url),
  title: { default: `${PROFILE.name} — ${PROFILE.title}`, template: `%s — ${PROFILE.name}` },
  description: PROFILE.description,
  openGraph: {
    type: "website",
    siteName: PROFILE.name,
    title: `${PROFILE.name} — ${PROFILE.title}`,
    description: "Systems, selected work and field notes from Surat, India.",
    url: PROFILE.url,
  },
  twitter: { card: "summary_large_image", site: "@hitarthbuilds", creator: "@hitarthbuilds" },
  alternates: { canonical: "/", types: { "application/rss+xml": [{ url: "/rss.xml", title: "Field notes" }] } },
  robots: IS_CANONICAL_HOST ? { index: true, follow: true } : { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#0b0a09", colorScheme: "light" };

/**
 * Runs before first paint. Marks the page as scripted, turns on scroll-scrubbed motion unless reduced
 * motion is preferred, decides whether the opening screen plays (home page, first visit of the
 * session), and starts the page covered by its curtain when it was reached through an in-site link.
 * If the app never hydrates, everything is shown. The classes it adds are kept in window.__hdBoot,
 * so BootGuard can put them back if React ever has to redraw the page from scratch.
 */
const BOOT = `(function(d){d.classList.add("interactive");var r=false,s=false;try{r=matchMedia("(prefers-reduced-motion: reduce)").matches}catch(e){}if(!r)d.classList.add("scrub");if(!r&&innerWidth>=900&&innerHeight>=600)d.classList.add("dive","seq");try{s=!!sessionStorage.getItem("hd-intro");if(sessionStorage.getItem("hd-nav")){sessionStorage.removeItem("hd-nav");if(!r)d.classList.add("nav-in")}}catch(e){}if(r||s||location.pathname!=="/")d.classList.add("intro-skip");window.__hdBoot=["interactive","scrub","nav-in","intro-skip"].filter(function(c){return d.classList.contains(c)});setTimeout(function(){if(!window.__hdReady)d.classList.add("intro-skip","intro-done","reveal-fallback");d.classList.remove("nav-in","nav-out")},4500)})(document.documentElement)`;

/** The moving lines at the top of the footer: what is on offer, then the sites that are live. */
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${flair.variable} ${sans.variable} ${serif.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: BOOT }} />
      </head>
      <body id="top">
        <BootGuard />
        <SiteOnly>
          <Analytics />
          <Motion />
          <Mast />
        </SiteOnly>
        {children}
        <SiteOnly>
          <Footer />
          <Transit />
          <Cursor />
        </SiteOnly>
      </body>
    </html>
  );
}
