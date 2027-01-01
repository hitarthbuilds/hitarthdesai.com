import type { CSSProperties, ReactNode } from "react";

/* A link that leaves the site. */
export function Ext({ href, className, children, cursor, magnetic }: { href: string; className?: string; children: ReactNode; cursor?: string; magnetic?: boolean }) {
  return (
    <a href={href} className={className} target="_blank" rel="noopener noreferrer" data-cursor={cursor} data-magnetic={magnetic ? "" : undefined}>
      {children}
    </a>
  );
}

export const Arrow = ({ dir = "out" }: { dir?: "out" | "down" | "right" }) => (
  <span className="arr" aria-hidden="true">
    {dir === "out" ? "↗" : dir === "down" ? "↓" : "→"}
  </span>
);

/*
  Text cut into words so each one can rise from behind its own baseline.
  Wrap a phrase in underscores to set it in italics: "the _unglamorous parts._"
*/
/* Large headings break after a hyphen if they are allowed to, which leaves "e-" alone at the end of a line. */
export function Whole({ text }: { text: string }) {
  return text.split(/(\b[A-Za-z]-[A-Za-z]+)/).map((part, i) =>
    i % 2 ? (
      <span key={i} style={{ whiteSpace: "nowrap" }}>
        {part}
      </span>
    ) : (
      part
    ),
  );
}

export function splitWords(text: string) {
  let em = false;
  return text.split(" ").map((raw) => {
    let word = raw;
    if (word.startsWith("_")) {
      em = true;
      word = word.slice(1);
    }
    const italic = em;
    if (word.endsWith("_")) {
      em = false;
      word = word.slice(0, -1);
    }
    return { word, italic };
  });
}

export function Split({ text, as: Tag = "p", className = "" }: { text: string; as?: "p" | "h1" | "h2" | "h3" | "span" | "div"; className?: string }) {
  const words = splitWords(text);
  return (
    <Tag className={`split ${className}`} data-reveal="">
      {words.flatMap((w, i) => [
        <span className="w" key={i}>
          <span className={w.italic ? "wi em" : "wi"} style={{ "--i": i } as CSSProperties}>
            {w.word}
          </span>
        </span>,
        i < words.length - 1 ? " " : null,
      ])}
    </Tag>
  );
}

export function SectionHead({ no, label, aside, title }: { no: string; label: string; aside?: ReactNode; title: string }) {
  return (
    <header className="sec-head">
      <p className="eyebrow mono" data-reveal="">
        <span>
          <b>{no}</b> {label}
        </span>
        {aside ? <span>{aside}</span> : null}
      </p>
      <Split as="h2" className="display" text={title} />
    </header>
  );
}
