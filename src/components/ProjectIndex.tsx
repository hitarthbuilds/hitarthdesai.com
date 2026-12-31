"use client";

import { useState } from "react";
import { LIVE } from "@/content/live";

const pad = (n: number) => String(n).padStart(2, "0");

/** The live sites as a list, each with its address. The picture for the row under the pointer shows in its own pane beside the list. */
export function ProjectIndex() {
  const [hover, setHover] = useState(LIVE[0].slug);
  const at = Math.max(0, LIVE.findIndex((l) => l.slug === hover));
  const current = LIVE[at].project;

  return (
    <div className="ix">
      <div className="ix-grid">
        <ul className="ix-rows">
          {LIVE.map(({ project: p, host }, i) => (
            <li key={p.slug}>
              <a className="ix-row" href={`/projects/${p.slug}`} data-pt-label={p.name} aria-current={hover === p.slug ? "true" : undefined} onPointerEnter={() => setHover(p.slug)} onFocus={() => setHover(p.slug)}>
                <span className="mono ix-n">{pad(i + 1)}</span>
                <img className="ix-thumb" src={p.image} alt="" width={160} height={100} loading="lazy" decoding="async" />
                <span className="ix-name dx">{p.name}</span>
                <span className="ix-field">{p.field}</span>
                <span className="mono ix-kind">{host}</span>
                <span className="ix-arrow" aria-hidden="true">
                  →
                </span>
              </a>
            </li>
          ))}
        </ul>
        <aside className="ix-pane" aria-hidden="true">
          <div className="ix-shot">
            {LIVE.map(({ project: p }) => (
              <img key={p.slug} src={p.image} alt="" width={800} height={500} loading="lazy" decoding="async" className={hover === p.slug ? "is-on" : undefined} />
            ))}
          </div>
          <p className="mono">
            <span>{pad(at + 1)}</span>
            <span>{current.field}</span>
          </p>
          <p className="ix-desc">{current.description}</p>
        </aside>
      </div>
    </div>
  );
}
