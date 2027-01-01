import type { Metadata, Viewport } from "next";
import {
  Anek_Latin,
  Anton,
  Archivo,
  Bricolage_Grotesque,
  Cormorant,
  Fraunces,
  Geist,
  Hanken_Grotesk,
  Instrument_Serif,
  JetBrains_Mono,
  Mona_Sans,
  Unbounded,
} from "next/font/google";
import { PROFILE } from "@/content/profile";
import { IS_CANONICAL_HOST } from "@/lib/site";
import { Analytics } from "@/site/components/Analytics";
import InlineScript from "@/site/components/InlineScript";
import JsonLd from "@/site/components/JsonLd";
import Shell from "@/site/components/Shell";
import { graph, PERSON, WEBSITE } from "@/site/lib/seo";
import "lenis/dist/lenis.css";
import "./globals.css";
import "./shell.css";
import "./parts/frame.css";

/* The site's own voice: a wide display face, a quiet sans for reading, a mono for facts. The serif and the poster face each belong to one page. */
const disp = Unbounded({ subsets: ["latin"], variable: "--f-disp", display: "swap" });
const poster = Anton({ subsets: ["latin"], weight: "400", variable: "--f-poster", display: "swap", preload: false });
const serif = Cormorant({ subsets: ["latin"], style: ["normal", "italic"], variable: "--f-serif", display: "swap", preload: false });
const sans = Hanken_Grotesk({ subsets: ["latin"], variable: "--f-sans", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--f-mono", display: "swap" });

/* One typeface per client world, as close as Google Fonts gets to each site's own voice. */
const shott = Bricolage_Grotesque({ subsets: ["latin"], axes: ["opsz"], variable: "--f-shott", display: "swap", preload: false });
const grassroot = Mona_Sans({ subsets: ["latin"], axes: ["wdth"], variable: "--f-grassroot", display: "swap", preload: false });
const fossae = Instrument_Serif({ subsets: ["latin"], weight: "400", style: ["normal", "italic"], variable: "--f-fossae", display: "swap", preload: false });
const pooja = Anek_Latin({ subsets: ["latin"], variable: "--f-pooja", display: "swap", preload: false });
const barenature = Fraunces({ subsets: ["latin"], style: ["normal", "italic"], axes: ["opsz"], variable: "--f-barenature", display: "swap", preload: false });
const arytrains = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--f-arytrains", display: "swap", preload: false });
const shahbv = Geist({ subsets: ["latin"], variable: "--f-shahbv", display: "swap", preload: false });

const fonts = [disp, poster, serif, sans, mono, shott, grassroot, fossae, pooja, barenature, arytrains, shahbv].map((f) => f.variable).join(" ");

const TITLE = "Hitarth Desai · AI systems engineer and web developer";
const DESCRIPTION =
  "Hitarth Desai builds websites, software, SaaS products and AI systems for clients worldwide. Nine client builds to look through, and fixed prices from $750.";

export const metadata: Metadata = {
  metadataBase: new URL(PROFILE.url),
  title: { default: TITLE, template: `%s · ${PROFILE.name}` },
  description: DESCRIPTION,
  applicationName: PROFILE.name,
  authors: [{ name: PROFILE.name, url: PROFILE.url }],
  creator: PROFILE.name,
  publisher: PROFILE.name,
  category: "technology",
  alternates: { canonical: "/", types: { "application/rss+xml": [{ url: "/rss.xml", title: "Field notes · Hitarth Desai" }] } },
  openGraph: { type: "website", siteName: PROFILE.name, locale: "en_US", url: "/", title: TITLE, description: DESCRIPTION },
  twitter: { card: "summary_large_image", site: "@hitarthbuilds", creator: "@hitarthbuilds", title: TITLE, description: DESCRIPTION },
  // Only the real domain is indexed; previews and *.vercel.app builds stay out of search.
  robots: IS_CANONICAL_HOST
    ? { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 } }
    : { index: false, follow: false },
  // Ownership tags for Search Console and Bing Webmaster Tools, read from the environment so nothing is hard-coded.
  verification: {
    google: process.env.GOOGLE_SITE_VERIFICATION || undefined,
    other: process.env.BING_SITE_VERIFICATION ? { "msvalidate.01": process.env.BING_SITE_VERIFICATION } : undefined,
  },
  formatDetection: { telephone: false, address: false, email: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0a0a0a",
};

/* Decide before first paint whether the page moves, and whether this tab has already seen the loader, so nothing flashes in and then hides. */
const boot = `(function(){var d=document.documentElement;var still=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;d.classList.add(still?'is-static':'motion');var seen=false;try{seen=!!sessionStorage.getItem('hd-seen')}catch(e){}window.__hdSeen=seen;if(seen)d.classList.add('seen')})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={fonts} suppressHydrationWarning>
      <head>
        <InlineScript html={boot} />
        <noscript>
          <style>{`.loader{display:none!important}`}</style>
        </noscript>
      </head>
      <body>
        <a className="skip" href="#main">
          Skip to the page
        </a>
        <Shell>{children}</Shell>
        <JsonLd data={graph(PERSON, WEBSITE)} />
        <Analytics />
      </body>
    </html>
  );
}
