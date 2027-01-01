import { Pitch } from "@/components/Pitch";
import { Smoke } from "@/components/fx/Smoke";
import type { Metadata } from "next";
import { ProjectIndex } from "@/components/ProjectIndex";
import { VoicesSection } from "@/components/VoicesSection";
import { WorkRail } from "@/components/WorkRail";
import { LIVE } from "@/content/live";
import { PROFILE } from "@/content/profile";
import "@/styles/pages.css";

const DESCRIPTION = "Work by Hitarth Desai that is live today: a SaaS product, storefronts and client websites, each with a case study and a link to the site.";

export const metadata: Metadata = {
  title: "Work",
  description: DESCRIPTION,
  alternates: { canonical: "/work" },
  openGraph: { type: "website", siteName: PROFILE.name, title: `Work — ${PROFILE.name}`, description: DESCRIPTION, url: "/work", images: [{ url: "/opengraph-image.jpg", width: 1200, height: 630 }] },
};

const pad = (n: number) => String(n).padStart(2, "0");
const WORDS = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"];
const word = (n: number) => WORDS[n] ?? String(n);

export default function WorkPage() {
  // Only what a visitor can open and use today. The other case studies stay online at their own addresses.
  const n = LIVE.length;
  const clients = LIVE.filter((l) => l.project.category === "Client work").length;
  const lines = [`${word(n)} sites.`, "All live."];
  return (
    <main id="main" className="pg pg-work" data-tone="dark">
      <header className="pg-hero wk-hero has-smoke">
        <Smoke />
        <p className="mono kick pg-kick">
          <b>(02) Work</b>
          <span>
            {pad(n)} sites · all live
          </span>
        </p>
        <h1 className="wk-title dx" style={{ "--n": Math.max(...lines.map((l) => l.length)) } as React.CSSProperties}>
          <span className="wk-line" data-reveal="words">
            <span className="w">
              <span className="wi">{word(n)}</span>
            </span>{" "}
            <span className="w">
              <span className="wi" style={{ "--i": 1 } as React.CSSProperties}>
                sites<i className="dot">.</i>
              </span>
            </span>
          </span>
          <span className="wk-line wk-line--it" data-reveal="words" style={{ "--delay": "160ms" } as React.CSSProperties}>
            <span className="w">
              <span className="wi" style={{ "--i": 2 } as React.CSSProperties}>
                All{" "}
                <span className="mk">
                  live<i className="dot">.</i>
                </span>
              </span>
            </span>
          </span>
        </h1>
        <div className="wk-say">
          <p className="wk-lede" data-reveal="up">
            {word(n - clients)} AI {n - clients === 1 ? "system" : "systems"} and {word(clients).toLowerCase()} client builds, all running today, each with a case study.
          </p>
          <p className="mono wk-hint" data-reveal="up" aria-hidden="true">
            <span className="wk-hint-pin">Scroll to run the rail ↓</span>
            <span className="wk-hint-swipe">Swipe the rail →</span>
          </p>
        </div>
      </header>
      <WorkRail />
      <section className="sec sheet wk-index" id="index" data-tone="light" aria-labelledby="ix-title">
        <header className="sec-head">
          <p className="mono kick">
            <b>Index</b>
            <span>Every live site, with its case study</span>
          </p>
          <h2 className="sec-title dx" id="ix-title" data-reveal="up">
            All <span className="mk">{word(n).toLowerCase()}<i className="dot">.</i></span>
          </h2>
        </header>
        <ProjectIndex />
      </section>
      <VoicesSection tone="hi" />
      <Pitch from="work" lead={`You’ve seen the ${word(n).toLowerCase()}`} />
    </main>
  );
}
