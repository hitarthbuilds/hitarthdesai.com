import type { Metadata } from "next";
import { SubHeader } from "@/components/SubHeader";
import { PROFILE } from "@/content/profile";
import { EnquiryForm } from "./form";
import "@/styles/case.css";
import "@/styles/blog.css";
import "@/styles/contact.css";

const DESCRIPTION = "Hire Hitarth Desai for contract work: AI features, document extraction, SaaS products, web apps and websites. Remote, worldwide.";

export const metadata: Metadata = {
  title: "Start a project",
  description: DESCRIPTION,
  alternates: { canonical: "/contact" },
  // Without its own entry the page inherits the home page's title and URL when shared.
  openGraph: { type: "website", siteName: PROFILE.name, title: `Start a project — ${PROFILE.name}`, description: DESCRIPTION, url: "/contact", images: [{ url: "/opengraph-image.jpg", width: 1200, height: 630 }] },
};

export default async function ContactPage({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  const { from } = await searchParams;
  return (
    <div className="case-body">
      <SubHeader back={{ href: "/", label: "Home" }} />
      <main id="main" className="blog-main">
        <header className="post-head">
          <h1 className="post-title">Start a project</h1>
          <p className="post-excerpt">Tell me what you want built. I work remotely with teams anywhere, on a scoped project or a few days a week.</p>
        </header>
        <div className="enquiry">
          <EnquiryForm from={typeof from === "string" ? from.slice(0, 200) : ""} />
          <p className="enquiry-note">
            Rather not use a form?{" "}
            <a href={PROFILE.linkedin} rel="noreferrer">
              Message me on LinkedIn
            </a>
            . What you send here is only used to reply to you.
          </p>
        </div>
      </main>
    </div>
  );
}
