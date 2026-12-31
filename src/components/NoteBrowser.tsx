"use client";

import { useEffect, useMemo, useRef, useState } from "react";

export type BrowseNote = {
  slug: string;
  title: string;
  excerpt: string;
  date: string;
  dateLabel: string;
  readMinutes: number;
  thumb: string;
  alt: string;
  topics: string[];
  /** Lower-cased title, excerpt and tags: what the search box looks through. */
  hay: string;
};
export type BrowseTopic = { key: string; label: string; count: number };

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Every field note as a card, with a search box and topic filters above the grid. Notes that do not
 * match are hidden rather than removed, so each card keeps its place in the document and its reveal.
 * The topic and the search live in the address (?topic=…&q=…), so a filtered list can be linked to.
 * Without scripting the tools are hidden and the full list is simply there.
 */
export function NoteBrowser({ notes, topics }: { notes: BrowseNote[]; topics: BrowseTopic[] }) {
  const [topic, setTopic] = useState("");
  const [q, setQ] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const [ready, setReady] = useState(false);

  // Start from the address, once.
  useEffect(() => {
    const p = new URLSearchParams(location.search);
    const t = p.get("topic") ?? "";
    if (topics.some((x) => x.key === t)) setTopic(t);
    setQ((p.get("q") ?? "").slice(0, 80));
    setReady(true);
  }, [topics]);

  // Keep the address in step, without adding history entries.
  useEffect(() => {
    if (!ready) return;
    const p = new URLSearchParams(location.search);
    if (topic) p.set("topic", topic);
    else p.delete("topic");
    if (q.trim()) p.set("q", q.trim());
    else p.delete("q");
    const s = p.toString();
    history.replaceState(history.state, "", `${location.pathname}${s ? `?${s}` : ""}${location.hash}`);
  }, [ready, topic, q]);

  // "/" jumps to the search box, Escape empties it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const typing = !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable);
      if (e.key === "/" && !typing && !e.metaKey && !e.ctrlKey && !e.altKey && !document.body.classList.contains("menu-open")) {
        e.preventDefault();
        input.current?.focus();
      } else if (e.key === "Escape" && el === input.current) {
        setQ("");
      }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  const shown = useMemo(() => {
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    return notes.map((n) => (!topic || n.topics.includes(topic)) && terms.every((t) => n.hay.includes(t)));
  }, [notes, topic, q]);
  const count = shown.filter(Boolean).length;
  const filtered = !!topic || !!q.trim();
  const reset = () => {
    setTopic("");
    setQ("");
  };

  return (
    <section className="blog-all" aria-labelledby="nb-title">
      <div className="mono blog-count">
        <b id="nb-title">Every note</b>
        <span aria-live="polite">{filtered ? `${pad(count)} of ${pad(notes.length)} shown` : `${pad(notes.length)} published`}</span>
      </div>
      <div className="nb-tools">
        <label className="nb-search">
          <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
            <circle cx="8.5" cy="8.5" r="5.6" fill="none" stroke="currentColor" strokeWidth="1.6" />
            <path d="m13 13 4.4 4.4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
          <input ref={input} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the notes" aria-label="Search field notes" autoComplete="off" spellCheck={false} maxLength={80} enterKeyHint="search" />
          <kbd aria-hidden="true">/</kbd>
        </label>
        <div className="nb-chips" role="group" aria-label="Filter by topic">
          <button type="button" className="nb-chip" aria-pressed={!topic} onClick={() => setTopic("")} data-track="ui_click" data-track-control="notes_topic_all">
            All <sup>{notes.length}</sup>
          </button>
          {topics.map((t) => (
            <button key={t.key} type="button" className="nb-chip" aria-pressed={topic === t.key} onClick={() => setTopic(topic === t.key ? "" : t.key)} data-track="ui_click" data-track-control={`notes_topic_${t.key}`}>
              {t.label} <sup>{t.count}</sup>
            </button>
          ))}
        </div>
      </div>
      <ol className="blog-grid" hidden={count === 0}>
        {notes.map((p, i) => (
          <li key={p.slug} hidden={!shown[i]} data-reveal="up" style={{ "--delay": `${(i % 3) * 80}ms` } as React.CSSProperties}>
            <a className="blog-card" href={`/blog/${p.slug}`} data-cursor="Read" data-pt-label="Field note">
              <span className="blog-card-art">
                <img src={p.thumb} alt={p.alt} width={720} height={480} loading={i < 6 ? "eager" : "lazy"} decoding="async" />
              </span>
              <span className="mono note-meta">
                <b>{pad(notes.length - i)}</b>
                <time dateTime={p.date}>{p.dateLabel}</time>
                <span>{p.readMinutes} min read</span>
              </span>
              <span className="blog-card-title">{p.title}</span>
              <span className="blog-card-excerpt">{p.excerpt}</span>
            </a>
          </li>
        ))}
      </ol>
      {count === 0 && (
        <p className="nb-empty">
          Nothing matches that.{" "}
          <button type="button" onClick={reset}>
            Show every note
          </button>
        </p>
      )}
    </section>
  );
}
