import type { Metadata } from "next";
import { BriefBuilder, type BriefOption } from "@/components/BriefBuilder";
import { Clock } from "@/components/Clock";
import { VoiceQuote } from "@/components/VoicesSection";
import { PROFILE } from "@/content/profile";
import { PLANS } from "@/content/services";
import { EnquiryForm } from "./form";
import "@/styles/pages.css";
import "@/styles/contact.css";

const DESCRIPTION = "Hire Hitarth Desai for contract work: AI features, document extraction, SaaS products, web apps and websites. Remote, worldwide.";

export const metadata: Metadata = {
  title: "Start a project",
  description: DESCRIPTION,
  alternates: { canonical: "/contact" },
  // Without its own entry the page inherits the home page's title and URL when shared.
  openGraph: { type: "website", siteName: PROFILE.name, title: `Start a project — ${PROFILE.name}`, description: DESCRIPTION, url: "/contact", images: [{ url: "/opengraph-image.jpg", width: 1200, height: 630 }] },
};

const price = (key: string) => PLANS.find((p) => p.key === key)?.price ?? "";
/** What can be tapped at the top of the form. The keys match the services and plans, so links to this page can pre-pick them. */
const BRIEF: BriefOption[] = [
  { key: "landing-page", label: `Landing page · ${price("landing-page")}`, short: `Landing · ${price("landing-page")}`, say: `Landing page (${price("landing-page")})` },
  { key: "websites", label: "Website", say: "Website" },
  { key: "software", label: "Software", say: "Software" },
  { key: "saas", label: "SaaS product", say: "SaaS product" },
  { key: "ai-systems", label: "AI system", say: "AI system" },
  { key: "consultancy", label: "Consultancy", say: "Consultancy" },
  { key: "care-plan", label: `Care plan · ${price("care-plan")}/mo`, short: `Care · ${price("care-plan")}/mo`, say: `Care plan (${price("care-plan")}/mo)` },
  { key: "unsure", label: "Not sure yet", say: "Not sure yet, I’d like advice" },
];
const NEXT = [
  { lead: "You send the brief.", rest: "A few lines is enough to start." },
  { lead: "I reply by email,", rest: "with questions or with a scope." },
  { lead: "You get a price before any work starts.", rest: "Fixed for the two plans, quoted for the rest." },
];

export default async function ContactPage({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  const { from } = await searchParams;
  return (
    <main id="main" className="pg pg-contact ct pg-last" data-tone="night">
      <header className="ct-copy">
        <p className="mono kick pg-kick">
          <b>(05) Contact</b>
          <span>Remote · worldwide</span>
        </p>
        <h1 className="ct-title dx" data-reveal="up">
          Start a <span className="mk">project<i className="dot">.</i></span>
        </h1>
        <p className="ct-lede" data-reveal="up" style={{ "--delay": "100ms" } as React.CSSProperties}>
          Tell me what you want built. I work remotely with teams anywhere, on a scoped project or a few days a week.
        </p>
        <dl className="ct-facts" data-reveal="up" style={{ "--delay": "180ms" } as React.CSSProperties}>
          <div>
            <dt className="mono">Based in</dt>
            <dd>
              Surat, India · <Clock />
            </dd>
          </div>
          <div>
            <dt className="mono">Elsewhere</dt>
            <dd>
              <a href={PROFILE.linkedin} rel="noreferrer">
                LinkedIn
              </a>
              <a href={PROFILE.github} rel="noreferrer">
                GitHub
              </a>
            </dd>
          </div>
          <div>
            <dt className="mono">Résumé</dt>
            <dd>
              <a href={PROFILE.resume} download="Hitarth-Desai-Resume.pdf">
                Download the PDF
              </a>
            </dd>
          </div>
        </dl>
      </header>
      <div className="ct-card enquiry" data-tone="light" data-reveal="up" style={{ "--delay": "140ms" } as React.CSSProperties}>
        <BriefBuilder from={typeof from === "string" ? from.slice(0, 200) : ""} options={BRIEF} />
        <EnquiryForm from={typeof from === "string" ? from.slice(0, 200) : ""} />
        <p className="enquiry-note">
          Rather not use a form?{" "}
          <a href={PROFILE.linkedin} rel="noreferrer">
            Message me on LinkedIn
          </a>
          . What you send here is only used to reply to you.
        </p>
      </div>
      <section className="ct-next" aria-labelledby="ct-next-title" data-reveal="up" style={{ "--delay": "220ms" } as React.CSSProperties}>
        <h2 className="mono" id="ct-next-title">
          What happens next
        </h2>
        <ol>
          {NEXT.map((n, i) => (
            <li key={n.lead}>
              <span className="mono">{String(i + 1).padStart(2, "0")}</span>
              <p>
                <b>{n.lead}</b> {n.rest}
              </p>
            </li>
          ))}
        </ol>
        <VoiceQuote className="ct-voice" />
      </section>
    </main>
  );
}
