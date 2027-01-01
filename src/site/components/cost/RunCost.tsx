"use client";

import { useState, type CSSProperties } from "react";
import { track } from "@/lib/analytics";
import { BRIEF_KEY, RUN, runMonthly } from "@/site/lib/run";
import { money } from "@/site/lib/pricing";

type Key = keyof typeof RUN;
const FIELDS: { key: Key; label: string; hint: string; step: number; max: number }[] = [
  { key: "perDay", label: "Requests a day", hint: "how often it is asked to do the job", step: 50, max: 10_000_000 },
  { key: "calls", label: "Model calls per request", hint: "an agent that plans, calls tools and checks makes several", step: 1, max: 200 },
  { key: "tokIn", label: "Tokens read per call", hint: "the prompt, the tools and what it was given", step: 500, max: 2_000_000 },
  { key: "tokOut", label: "Tokens written per call", hint: "what it sends back", step: 100, max: 200_000 },
  { key: "priceIn", label: "$ per million tokens read", hint: "from your provider’s price page", step: 0.5, max: 1000 },
  { key: "priceOut", label: "$ per million tokens written", hint: "from your provider’s price page", step: 0.5, max: 1000 },
];

const cents = (usd: number) => (usd < 1 ? `$${usd.toFixed(usd < 0.01 ? 4 : 3)}` : money(usd));

/*
  What an agent costs to run each month, from the visitor's own traffic. It opens on example figures,
  and the sum is the one printed beside it: nothing here is a quote from a model provider.
*/
export default function RunCost({ from }: { from: string }) {
  const [v, setV] = useState(RUN);
  const month = runMonthly(v);
  // The display is ten cells wide, and grows a cell at a time if the figure needs more.
  const figure = money(month);
  const cells = Math.max(10, figure.length);
  const perRequest = (v.calls * (v.tokIn * v.priceIn + v.tokOut * v.priceOut)) / 1e6;
  const set = (key: Key, raw: string, max: number) => {
    const n = Number(raw);
    setV((old) => ({ ...old, [key]: Number.isFinite(n) ? Math.min(max, Math.max(0, n)) : 0 }));
  };

  // The sum travels to the enquiry form, which opens with it already written in.
  const send = () => {
    const text = [
      "Running cost worked out on hitarthdesai.com/cost/ai-agent",
      `- ${v.perDay.toLocaleString("en-US")} requests a day, ${v.calls} model calls each`,
      `- ${v.tokIn.toLocaleString("en-US")} tokens read and ${v.tokOut.toLocaleString("en-US")} written per call`,
      `- at $${v.priceIn} and $${v.priceOut} per million tokens`,
      `About ${money(month)} a month in model calls.`,
    ].join("\n");
    try {
      sessionStorage.setItem(BRIEF_KEY, `${text}\n\n`);
    } catch {
      // Private browsing: the form simply opens empty.
    }
    track("quote_built", { method: "send", base: "ai-run", total_usd: Math.round(month) });
  };

  return (
    <div className="co-run">
      <div className="co-run__fields">
        {FIELDS.map((f) => (
          <label key={f.key} data-reveal="">
            <span className="mono">{f.label}</span>
            <input type="number" inputMode="decimal" min={0} max={f.max} step={f.step} value={v[f.key]} onChange={(e) => set(f.key, e.target.value, f.max)} />
            <small>{f.hint}</small>
          </label>
        ))}
      </div>
      <div className="co-run__out" data-reveal="">
        <div className="co-lcd co-lcd--small" aria-live="polite" style={{ "--cells": cells } as CSSProperties}>
          <p className="co-lcd__over mono">
            <span>Model calls · each month</span>
            <span>USD</span>
          </p>
          <p className="co-lcd__num">
            <span className="co-lcd__ghost" aria-hidden="true">
              {"8".repeat(cells - figure.length)}
            </span>
            <span>{figure}</span>
          </p>
          <p className="co-lcd__under">
            {cents(perRequest)} a request · {money(month * 12)} a year
          </p>
        </div>
        <p className="co-run__sum mono">
          requests × 30 × calls × (tokens read × price + tokens written × price) ÷ 1,000,000
        </p>
        <p className="co-run__note">
          It opens on example figures: made-up traffic, and example prices that are not any provider’s. Put in your own. Hosting, monitoring and the people who review its work are on top.
        </p>
        <a className="btn btn--solid" href={`/contact?from=${from}`} onClick={send} data-cursor="Opens the form">
          Send these numbers with a brief <span className="arr">→</span>
        </a>
      </div>
    </div>
  );
}
