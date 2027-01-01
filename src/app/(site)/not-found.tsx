import type { Metadata } from "next";
import { Foot } from "@/site/components/Door";
import { cases } from "@/site/lib/cases";
import { pages } from "@/site/lib/routes";
import "./parts/lost.css";

export const metadata: Metadata = { title: "Page not found", robots: { index: false, follow: true } };

/* No such page. Say so, and put every real page one click away. */
export default function NotFound() {
  return (
    <main className="pg pg--lost" id="main" data-not-found="">
      <header className="lost">
        <p className="mono">Error 404 · No such page</p>
        <h1 className="lost__title">
          Nothing<i>.</i>
        </h1>
        <p className="lost__text">That address doesn’t lead anywhere on this site. It may have moved when the site was rebuilt. Everything that exists is below.</p>
      </header>
      <nav className="lost__pages" aria-label="Pages">
        {pages.map((p) => (
          <a key={p.href} href={p.href} style={{ background: p.bg, color: p.ink }}>
            <b>{p.label}</b>
            <span className="mono">{p.kicker}</span>
          </a>
        ))}
      </nav>
      <nav className="lost__work mono" aria-label="Client builds">
        <span>Client builds</span>
        {cases.map((c) => (
          <a key={c.id} href={c.href}>
            {c.short}
          </a>
        ))}
      </nav>
      <Foot />
    </main>
  );
}
