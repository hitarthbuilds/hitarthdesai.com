import { Intro } from "@/components/Intro";
import { Creed } from "@/components/home/Creed";
import { Hero } from "@/components/home/Hero";
import { Statement } from "@/components/home/Statement";
import { WorkReel } from "@/components/home/WorkReel";
import { ServiceGallery } from "@/components/home/ServiceGallery";
import { Pitch } from "@/components/Pitch";
import { PlanCards } from "@/components/PlanCards";
import { Process } from "@/components/Process";
import { NoteCards, type Note } from "@/components/NoteCards";
import { FEATURED_NOTES } from "@/content/notes";
import { PROFILE } from "@/content/profile";
import { LIVE } from "@/content/live";
import { PROJECTS } from "@/content/projects";
import { coverOf, formatDate, getPost, getPosts } from "@/lib/posts";
import "@/styles/top.css";
import { VoicesSection } from "@/components/VoicesSection";
import "@/styles/home.css";

/** The line of type that crosses the page before the creed. */
const TICK = ["Legacy is built", "Not born", "Design", "Build", "Scale"];

export default async function Home() {
  const notes: Note[] = FEATURED_NOTES.flatMap((n) => {
    const post = getPost(n.slug);
    if (!post) return [];
    const { meta } = post;
    const cover = coverOf(n.slug);
    return [{ slug: n.slug, title: n.label, date: meta.date, dateLabel: formatDate(meta.date), readMinutes: meta.readMinutes, art: cover.src, thumb: cover.thumb, alt: cover.alt, excerpt: meta.excerpt ?? meta.description }];
  });

  // The stack, counted from the case studies: the tools used on more than one project come first.
  const uses = new Map<string, number>();
  for (const p of PROJECTS) for (const t of p.tools) uses.set(t, (uses.get(t) ?? 0) + 1);
  const stack = [...uses].map(([label, n]) => ({ label, uses: n })).sort((a, b) => b.uses - a.uses);
  // Dealt into three lines, so each line has its share of the tools used most.
  const rows = [0, 1, 2].map((r) => stack.filter((_, i) => i % 3 === r));

  return (
    <>
      <Intro />
      <main id="main">
        <Hero />
        <Statement
          figures={[
            { value: PROJECTS.length, label: "Projects built" },
            { value: LIVE.length, label: "Sites live today" },
            { value: getPosts().length, label: "Field notes published" },
          ]}
        />

        <div className="tick" data-tone="light" aria-hidden="true">
          <div className="tick-row">
            {[0, 1].map((k) => (
              <span key={k}>
                {TICK.map((t) => (
                  <b key={t} className="dx">
                    {t}
                    <i />
                  </b>
                ))}
              </span>
            ))}
          </div>
        </div>

        <Creed />

        <ServiceGallery />

        <Process kick="(03) Process" />

        <WorkReel />

        <VoicesSection />

        <Pitch />

        <section className="sec pl" id="plans" data-tone="hi" aria-labelledby="pl-title">
          <header className="sec-head">
            <p className="mono kick">
              <b>(05) Plans</b>
              <span>Fixed prices, in US dollars</span>
            </p>
            <h2 className="sec-title dx" id="pl-title" data-reveal="up">
              Two plans<i className="dot">.</i> The rest is <span className="mk">quoted<i className="dot">.</i></span>
            </h2>
            <a className="btn" href="/pricing" data-reveal="up">
              <span className="roll">
                <span>See the plans</span>
                <span aria-hidden="true">See the plans</span>
              </span>
              <i aria-hidden="true">→</i>
            </a>
          </header>
          <PlanCards full />
        </section>

        <section className="sec" id="stack" data-tone="dark" aria-labelledby="stk-title">
          <header className="sec-head">
            <p className="mono kick">
              <b>(06) Stack</b>
              <span>Every tool named in a case study here</span>
            </p>
            <h2 className="sec-title dx" id="stk-title" data-reveal="up">
              The <span className="mk">stack<i className="dot">.</i></span>
            </h2>
          </header>
          <div className="wall" aria-hidden="true">
            {rows.map((row, r) => (
              <div className="wall-row" key={r}>
                {[0, 1].map((k) => (
                  <span key={k}>
                    {row.map((t, i) => (
                      <b key={t.label} className={(i + r) % 2 ? "dx is-line" : "dx"}>
                        {t.label}
                        <sup>{String(t.uses).padStart(2, "0")}</sup>
                        <i />
                      </b>
                    ))}
                  </span>
                ))}
              </div>
            ))}
          </div>
          <ul className="sr-only">
            {stack.map((t) => (
              <li key={t.label}>
                {t.label}, {t.uses} {t.uses === 1 ? "project" : "projects"}
              </li>
            ))}
          </ul>
        </section>

        <section className="sec nt" id="writing" data-tone="light" aria-labelledby="nt-title">
          <header className="sec-head">
            <p className="mono kick">
              <b>(07) Field notes</b>
              <span>Writing on making LLMs reliable</span>
            </p>
            <h2 className="sec-title dx" id="nt-title" data-reveal="up">
              Field <span className="mk">notes<i className="dot">.</i></span>
            </h2>
            <a className="btn" href="/blog" data-reveal="up">
              <span className="roll">
                <span>All writing</span>
                <span aria-hidden="true">All writing</span>
              </span>
              <i aria-hidden="true">→</i>
            </a>
          </header>
          <NoteCards notes={notes} total={getPosts().length} />
        </section>
      </main>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Person",
            name: PROFILE.name,
            url: PROFILE.url,
            jobTitle: PROFILE.title,
            image: `${PROFILE.url}/media/hero-portrait.webp`,
            worksFor: { "@type": "Organization", name: "InfraDock AI" },
            alumniOf: { "@type": "CollegeOrUniversity", name: "Gujarat Technological University" },
            address: { "@type": "PostalAddress", addressLocality: PROFILE.location.city, addressRegion: PROFILE.location.region, addressCountry: PROFILE.location.countryCode },
            sameAs: PROFILE.sameAs,
            knowsAbout: ["AI systems engineering", "LLM structured outputs", "Document processing", "Data infrastructure", "Evaluation harnesses"],
          }),
        }}
      />
    </>
  );
}
