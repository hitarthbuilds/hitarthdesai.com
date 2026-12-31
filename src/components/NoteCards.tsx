export type Note = { slug: string; title: string; date: string; dateLabel: string; readMinutes: number; art: string; thumb?: string; alt: string; excerpt: string };

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Featured field notes: the first as a lead with a large cover, the others as a column of rows beside
 * it, each with its own smaller cover. The covers are steel specimens rendered for each note.
 */
export function NoteCards({ notes, total }: { notes: Note[]; total?: number }) {
  const [lead, ...rest] = notes;
  if (!lead) return null;
  return (
    <div className="nt-grid">
      <a className="nt-lead" href={`/blog/${lead.slug}`} data-cursor="Read" data-pt-label="Field note" data-reveal="up">
        <img src={lead.art} alt={lead.alt} width={1600} height={1067} loading="lazy" decoding="async" />
        <span className="mono nt-meta">
          <b>01</b>
          <time dateTime={lead.date}>{lead.dateLabel}</time>
          <span>{lead.readMinutes} min read</span>
        </span>
        <span className="nt-title dx">{lead.title}</span>
        <span className="nt-excerpt">{lead.excerpt}</span>
      </a>
      <ol className="nt-rows">
        {rest.map((n, i) => (
          <li key={n.slug} data-reveal="up" style={{ "--delay": `${(i + 1) * 90}ms` } as React.CSSProperties}>
            <a className="nt-row" href={`/blog/${n.slug}`} data-cursor="Read" data-pt-label="Field note">
              <img src={n.thumb ?? n.art} alt={n.alt} width={720} height={480} loading="lazy" decoding="async" />
              <span className="nt-row-text">
                <span className="mono nt-meta">
                  <b>{pad(i + 2)}</b>
                  <time dateTime={n.date}>{n.dateLabel}</time>
                  <span>{n.readMinutes} min read</span>
                </span>
                <span className="nt-title dx">{n.title}</span>
                <span className="nt-excerpt">{n.excerpt}</span>
              </span>
            </a>
          </li>
        ))}
        {total ? (
          <li data-reveal="up" style={{ "--delay": "270ms" } as React.CSSProperties}>
            <a className="nt-all" href="/blog">
              <span className="dx">{total}</span>
              <span className="nt-all-text">
                notes on extraction, validation, evals and the unglamorous parts of production AI
                <i aria-hidden="true">→</i>
              </span>
            </a>
          </li>
        ) : null}
      </ol>
    </div>
  );
}
