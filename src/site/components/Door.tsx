import type { Case } from "@/site/lib/cases";
import { nextPage, type Page } from "@/site/lib/routes";
import { person } from "@/site/lib/site";
import { Clock } from "./client-bits";
import { Ext } from "./ui";

/*
  The bottom of every page is the front of the next one: a band in the next page's colours and type.
  Clicking it plays that page's curtain.
*/
export function Door({ from }: { from: string }) {
  const p: Page = nextPage(from);
  return (
    <a className={`door door--${p.slug}`} href={p.href} style={{ background: p.bg, color: p.ink }} data-cursor="Go">
      <span className="door__kick mono">Next page · {p.kicker}</span>
      <span className="door__label">{p.label}</span>
      <span className="door__arrow" aria-hidden="true">
        →
      </span>
    </a>
  );
}

/* The same, for the next client. */
export function CaseDoor({ c }: { c: Case }) {
  return (
    <a className={`door door--case w--${c.id}`} href={c.href} style={{ background: c.bg, color: c.ink }} data-cursor={`Enter ${c.short}`}>
      <span className="door__kick mono">
        Next client · {String(c.no).padStart(2, "0")} / 09 · {c.type}
      </span>
      <span className="door__label wf">{c.short}</span>
      <span className="door__initial wf" aria-hidden="true" style={{ color: c.veil }}>
        {c.initial}
      </span>
    </a>
  );
}

/* One quiet line under the door, the same on every page. */
export function Foot() {
  return (
    <footer className="foot mono">
      <p>© 2027 Hitarth Desai</p>
      <p>
        {person.city} · <Clock /> IST
      </p>
      <p className="foot__links">
        {person.links.map((l) => (
          <Ext key={l.href} href={l.href}>
            {l.label}
          </Ext>
        ))}
      </p>
      <p>
        <a href="/contact">Start a project →</a>
      </p>
    </footer>
  );
}
