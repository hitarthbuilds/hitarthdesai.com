"use client";

import { useState } from "react";
import { day, type Note } from "@/site/lib/notes";


const FILTERS = [
  { id: "all", label: "All" },
  { id: "seerflow", label: "SeerFlow build log" },
  { id: "llm", label: "LLM pipelines" },
] as const;
type Filter = (typeof FILTERS)[number]["id"];

/* The classifieds at the back of the paper: every note, filterable. All of them are in the page; the list just opens. */
export default function NotesIndex({ notes }: { notes: Note[] }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState(false);
  const list = notes.filter((n) => filter === "all" || n.series === filter);

  return (
    <section className="np-index" aria-label="All notes">
      <header className="np-index__head">
        <h2>The index</h2>
        <div className="np-filters mono" role="group" aria-label="Filter notes">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              className={filter === f.id ? "is-on" : ""}
              aria-pressed={filter === f.id}
              onClick={() => {
                setFilter(f.id);
                setOpen(false);
              }}
            >
              {f.label} <i>{f.id === "all" ? notes.length : notes.filter((n) => n.series === f.id).length}</i>
            </button>
          ))}
        </div>
      </header>
      <ol className="np-list">
        {list.map((n, i) => (
          <li key={n.slug} hidden={!open && i >= 7}>
            <a href={`/blog/${n.slug}`} className="np-row" data-cursor="Read">
              <span className="np-row__no mono">{String(i + 1).padStart(2, "0")}</span>
              <span className="np-row__title">{n.title}</span>
              <span className="np-row__meta mono">
                {day(n.date)} · {n.min} min · {n.series === "seerflow" ? "SeerFlow" : "LLM pipelines"}
              </span>
              <span className="np-row__go" aria-hidden="true">
                →
              </span>
            </a>
          </li>
        ))}
      </ol>
      <p className="np-index__more">
        {!open && list.length > 7 ? (
          <button type="button" className="btn" onClick={() => setOpen(true)}>
            Show all {list.length}
          </button>
        ) : null}
        <a className="btn btn--solid" href="/contact?from=/blog">
          Hire the person who wrote them →
        </a>
      </p>
    </section>
  );
}
