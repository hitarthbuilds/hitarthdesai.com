"use client";

import { useRef, useState } from "react";

const MAX = 24;
const STOPS = [0, 3, 6, 12, 24];
const money = (n: number) => `$${n.toLocaleString("en-US")}`;

/** A number whose digits roll to their new values, like a counter on a pump. Read out as plain text beside it. */
function Rolling({ text }: { text: string }) {
  const chars = [...text];
  return (
    <span className="od" aria-hidden="true">
      {chars.map((c, i) => {
        // Keyed from the right, so the units column stays the units column when a digit is added.
        const key = chars.length - i;
        return /\d/.test(c) ? (
          <span key={key} className="od-d">
            <span className="od-col" style={{ "--d": Number(c) } as React.CSSProperties}>
              {Array.from({ length: 10 }, (_, d) => (
                <span key={d}>{d}</span>
              ))}
            </span>
          </span>
        ) : (
          <span key={`s${key}`} className="od-s">
            {c}
          </span>
        );
      })}
    </span>
  );
}

/**
 * The two fixed prices as something to turn: the landing page on or off, the care plan for a number
 * of months, and the total rolling as you go. Only arithmetic on the published prices; the button
 * carries the choice to the contact form.
 */
export function PlanDial({ landing, care }: { landing: number; care: number }) {
  const [page, setPage] = useState(true);
  const [months, setMonths] = useState(12);
  const out = useRef<HTMLParagraphElement>(null);

  const total = (page ? landing : 0) + months * care;


  const sum = page && months ? `${money(landing)} + ${months} × ${money(care)}` : page ? `${money(landing)}, once` : months ? `${months} × ${money(care)}` : "Nothing at a fixed price";
  const span = months ? `Over the first ${months === 1 ? "month" : `${months} months`}.` : page ? "One payment." : "";
  const picks = [page && "landing-page", months > 0 && "care-plan"].filter(Boolean).join(",");
  const href = picks ? `/contact?from=${encodeURIComponent(`brief:${picks}${months ? `;m=${months}` : ""}`)}` : "/contact?from=plan%3Acustom";
  const cta = picks ? "Start with this" : "Ask for a quote";

  return (
    <div className="pd">
      <div className="pd-controls">
        <button type="button" className="pd-switch" role="switch" aria-checked={page} onClick={() => setPage((v) => !v)} data-track="ui_click" data-track-control="dial_landing">
          <i aria-hidden="true" />
          <span>
            <b className="dx">Landing page</b>
            <small className="mono">{money(landing)} · one-time</small>
          </span>
        </button>
        <div className="pd-range">
          <label htmlFor="pd-months">
            <b className="dx">Care plan</b>
            <small className="mono">{money(care)} a month</small>
          </label>
          <output htmlFor="pd-months" className="dx">
            {months}
            <small className="mono">{months === 1 ? "month" : "months"}</small>
          </output>
          <input id="pd-months" type="range" min={0} max={MAX} step={1} value={months} onChange={(e) => setMonths(Number(e.target.value))} style={{ "--p": months / MAX } as React.CSSProperties} data-no-sparks="" />
          <div className="pd-stops mono" role="group" aria-label="Common lengths">
            {STOPS.map((s) => (
              <button key={s} type="button" aria-pressed={months === s} onClick={() => setMonths(s)}>
                {s}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="pd-out">
        <p className="mono pd-sum">{sum}</p>
        <p className="pd-total dx" ref={out}>
          <Rolling text={money(total)} />
          <span className="sr-only" aria-live="polite">
            {money(total)}
          </span>
        </p>
        <p className="pd-note">
          {span} Anything bigger than a landing page is <a href="#quoted-title">quoted</a>.
        </p>
        <a className="btn btn--hi" href={href} data-track="contact_click" data-track-method="form" data-track-source="plan_dial">
          <span className="roll">
            <span>{cta}</span>
            <span aria-hidden="true">{cta}</span>
          </span>
          <i aria-hidden="true">→</i>
        </a>
      </div>
    </div>
  );
}
