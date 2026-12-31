"use client";

import { useEffect, useMemo, useRef, useState } from "react";

export type PickNote = { slug: string; title: string; dateLabel: string; readMinutes: number };

/** The board at two sizes; CSS shows one of them. */
const SHAPES = [
  { name: "wide", rows: 3, cols: 30 },
  { name: "narrow", rows: 5, cols: 16 },
] as const;
const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
const PROMPT = "Not sure where to start?";

/** A title as lines of at most `cols` characters, or null when it needs more than `rows` of them. */
function lines(text: string, rows: number, cols: number) {
  const words = text.toUpperCase().replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/[—–]/g, "-").split(/\s+/).filter(Boolean);
  const out: string[] = [];
  for (const word of words) {
    if (word.length > cols) return null;
    const last = out[out.length - 1];
    if (last !== undefined && last.length + 1 + word.length <= cols) out[out.length - 1] = `${last} ${word}`;
    else out.push(word);
  }
  return out.length <= rows ? out : null;
}
/** The whole board as one string, the text centred top to bottom. */
function lay(text: string, rows: number, cols: number) {
  const fit = lines(text, rows, cols) ?? [];
  const top = Math.floor((rows - fit.length) / 2);
  return Array.from({ length: rows }, (_, r) => (fit[r - top] ?? "").padEnd(cols, " ")).join("");
}

/**
 * A departure board that picks a field note: every flap runs through letters and lands on a title
 * chosen at random, with a link to read it. For when the list below is too long to choose from.
 */
export function NotePicker({ notes }: { notes: PickNote[] }) {
  const root = useRef<HTMLDivElement>(null);
  const timer = useRef(0);
  const [picked, setPicked] = useState<PickNote | null>(null);
  const [spinning, setSpinning] = useState(false);
  // Only titles that fit both boards go in the drum.
  const drum = useMemo(() => notes.filter((n) => SHAPES.every((s) => lines(n.title, s.rows, s.cols))), [notes]);
  const start = useMemo(() => SHAPES.map((s) => [...lay(PROMPT, s.rows, s.cols)]), []);

  useEffect(() => () => clearInterval(timer.current), []);

  const pull = () => {
    const el = root.current;
    if (!el || !drum.length) return;
    const pool = drum.length > 1 ? drum.filter((n) => n.slug !== picked?.slug) : drum;
    const note = pool[Math.floor(Math.random() * pool.length)];
    setPicked(note);
    clearInterval(timer.current);
    const jobs = SHAPES.flatMap((shape) => {
      const board = el.querySelector(`.fl-board--${shape.name}`);
      const to = lay(note.title, shape.rows, shape.cols);
      return [...(board?.children ?? [])].map((cell, k) => ({ cell: cell as HTMLElement, to: to[k], left: cell.textContent === " " && to[k] === " " ? -1 : 3 + Math.floor((k % shape.cols) * 0.6) + Math.floor(k / shape.cols) * 2 + Math.floor(Math.random() * 4) }));
    });
    const show = (cell: HTMLElement, glyph: string, landed: boolean) => {
      cell.textContent = glyph;
      cell.dataset.f = cell.dataset.f === "a" ? "b" : "a";
      cell.toggleAttribute("data-set", landed);
    };
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      for (const j of jobs) if (j.left >= 0) show(j.cell, j.to, true);
      return;
    }
    setSpinning(true);
    timer.current = window.setInterval(() => {
      let busy = false;
      for (const j of jobs) {
        if (j.left < 0) continue;
        if (j.left === 0) show(j.cell, j.to, true);
        else {
          show(j.cell, GLYPHS[Math.floor(Math.random() * GLYPHS.length)], false);
          busy = true;
        }
        j.left--;
      }
      if (!busy) {
        clearInterval(timer.current);
        setSpinning(false);
      }
    }, 46);
  };

  const ready = picked && !spinning;
  return (
    <div className="fl" ref={root}>
      {SHAPES.map((shape, i) => (
        <div key={shape.name} className={`fl-board fl-board--${shape.name}`} style={{ "--cols": shape.cols } as React.CSSProperties} aria-hidden="true">
          {start[i].map((glyph, k) => (
            <span key={k} className="fl-cell" data-set="">
              {glyph}
            </span>
          ))}
        </div>
      ))}
      <div className="fl-out">
        <button type="button" className="btn btn--hi fl-pull" onClick={pull} disabled={spinning} data-track="ui_click" data-track-control="note_picker">
          {picked ? "Another" : "Pick one for me"}
          <i aria-hidden="true">↻</i>
        </button>
        {ready && (
          <a className="btn fl-go" href={`/blog/${picked.slug}`} data-pt-label="Field note" data-track="nav_click" data-track-destination={`/blog/${picked.slug}`} data-track-link-text="note_picker">
            <span className="roll">
              <span>Read it</span>
              <span aria-hidden="true">Read it</span>
            </span>
            <i aria-hidden="true">→</i>
          </a>
        )}
        <p className="mono fl-meta" aria-live="polite">
          {ready && (
            <>
              <span className="sr-only">{picked.title}. </span>
              {picked.dateLabel} · {picked.readMinutes} min read
            </>
          )}
        </p>
      </div>
    </div>
  );
}
