"use client";

import { PROFILE } from "@/content/profile";
import { FitLine } from "./FitLine";
import { Clock } from "./Clock";
import { Smoke } from "@/components/fx/Smoke";

const PAGES = [
  { href: "/", label: "Home" },
  { href: "/services", label: "Services" },
  { href: "/work", label: "Work" },
  { href: "/pricing", label: "Plans" },
  { href: "/about", label: "About" },
  { href: "/blog", label: "Field notes" },
];

const ELSEWHERE = [
  { href: PROFILE.linkedin, label: "LinkedIn" },
  { href: PROFILE.github, label: "GitHub" },
  { href: "https://x.com/hitarthbuilds", label: "X" },
  { href: "https://huggingface.co/hitarthbuilds", label: "Hugging Face" },
  { href: "https://pypi.org/user/hitarth_builds_10/", label: "PyPI" },
];

const NAME = "Hitarth Desai";

/**
 * Closes every page, on ink: the invitation, page and profile links, and the name set across the
 * full width.
 */
export function Footer() {
  return (
    <footer className="ft" id="contact" data-tone="dark" aria-labelledby="ft-heading">
      <Smoke gain={0.4} />
      <div className="ft-top">
        <p className="mono kick" data-reveal="up">
          <b>Get in touch</b>
          <span>Remote · worldwide</span>
        </p>
        <h2 id="ft-heading" className="ft-title dx" data-reveal="up">
          Let’s build something that <span className="mk">lasts<i className="dot">.</i></span>
        </h2>
        <div className="ft-cta" data-reveal="up">
          <a className="btn btn--hi" href="/contact" data-track="contact_click" data-track-method="form">
            <span className="roll">
              <span>Tell me about a project</span>
              <span aria-hidden="true">Tell me about a project</span>
            </span>
            <i aria-hidden="true">→</i>
          </a>
          <a className="btn" href={PROFILE.linkedin} data-cursor="Say hi">
            <span className="roll">
              <span>Message on LinkedIn</span>
              <span aria-hidden="true">Message on LinkedIn</span>
            </span>
            <i aria-hidden="true">↗</i>
          </a>
          <a className="btn" href={PROFILE.resume} download="Hitarth-Desai-Resume.pdf">
            <span className="roll">
              <span>Résumé (PDF)</span>
              <span aria-hidden="true">Résumé (PDF)</span>
            </span>
            <i aria-hidden="true">↓</i>
          </a>
        </div>
      </div>
      <div className="ft-cols">
        <nav aria-label="Pages" className="ft-col">
          <p className="mono">Pages</p>
          {PAGES.map((l) => (
            <a key={l.href} href={l.href}>
              <span className="roll">
                <span>{l.label}</span>
                <span aria-hidden="true">{l.label}</span>
              </span>
            </a>
          ))}
        </nav>
        <nav aria-label="Elsewhere" className="ft-col">
          <p className="mono">Elsewhere</p>
          {ELSEWHERE.map((l) => (
            <a key={l.href} href={l.href}>
              <span className="roll">
                <span>{l.label}</span>
                <span aria-hidden="true">{l.label}</span>
              </span>
            </a>
          ))}
        </nav>
        <div className="ft-col ft-col--note">
          <p className="mono">Where</p>
          <p>
            Surat, India · <Clock />
          </p>
          <p>AI systems engineer at InfraDock AI. Client work: websites, software and SaaS products.</p>
        </div>
      </div>
      <p className="ft-name" aria-hidden="true">
        <FitLine text={NAME} when="view" />
      </p>
      <div className="ft-bar mono">
        <span>© MMXXVI — Hitarth Desai. All rights reserved</span>
        <a href="#top">Back to top ↑</a>
      </div>
    </footer>
  );
}
