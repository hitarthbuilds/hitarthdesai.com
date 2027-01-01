"use client";

import type { CSSProperties } from "react";
import { cases } from "@/site/lib/cases";
import { estimate, lakh, presetQuote } from "@/site/lib/pricing";
import { store, useStore } from "@/site/lib/store";
import { CurrencySwitch, Money } from "./client-bits";
import { useGo } from "./Shell";
import { Arrow, Split } from "./ui";

/* A light client colour for the bars and initials, whatever the client's own ground is. */
const tint = (bg: string, veil: string, acc: string) => (/^#(0|1|2)/.test(veil) ? (/^#(0|1|2)/.test(bg) ? acc : bg) : veil);

/*
  Every build, priced with the list on the pricing page.
  These are estimates of what each would be quoted at today. They are not what any client paid.
*/
export default function Ledger() {
  const cur = useStore((s) => s.cur);
  const go = useGo();

  const rows = cases.map((c) => ({ c, usd: estimate(c.preset), color: tint(c.bg, c.veil, c.acc) }));
  const total = rows.reduce((s, r) => s + r.usd, 0);
  const top = Math.max(...rows.map((r) => r.usd));

  return (
    <section className="ledger" id="ledger" aria-label="What these builds would cost today">
      <header className="sec-head">
        <p className="eyebrow mono" data-reveal="">
          <span>
            <b>The work, priced</b> Nine builds
          </span>
          <span>Estimates, not invoices</span>
        </p>
        <Split as="h2" className="display" text="What nine builds like these _are quoted at today._" />
      </header>

      <div className="ledger__sum" data-reveal="">
        <div className="ledger__total">
          <p className="mono">All nine, built again from scratch</p>
          <p className="ledger__big">
            <Money usd={total} roll />
          </p>
          <p className="ledger__alt mono">{cur === "usd" ? `About ${lakh(total)} at ₹88 to the dollar` : "Shown in rupees at ₹88 to the dollar, rounded"}</p>
        </div>
        <div className="ledger__ctl">
          <CurrencySwitch />
          <p className="ledger__fine">
            Each figure comes from the price list on the pricing page, applied to what that build contains. It is what I would quote for one like it now. It is not what the client paid.
          </p>
        </div>
      </div>

      <div className="ledger__bar" role="img" aria-label="Each build’s share of the total" data-reveal="">
        {rows.map((r) => (
          <i key={r.c.id} style={{ flexGrow: r.usd, background: r.color } as CSSProperties} title={`${r.c.name}: $${r.usd.toLocaleString("en-US")}`} />
        ))}
      </div>

      <ol className="ledger__rows">
        {rows.map((r) => (
          <li key={r.c.id} className={`w--${r.c.id}`} data-reveal="" style={{ "--c": r.color, "--share": r.usd / top } as CSSProperties}>
            <a className="ledger__jump" href={r.c.href} aria-label={`Open ${r.c.name}`} data-cursor={`Enter ${r.c.short}`}>
              <span className="ledger__no mono">{String(r.c.no).padStart(2, "0")}</span>
              <span className="ledger__letter wf" aria-hidden="true">
                {r.c.initial}
              </span>
              <span className="ledger__name">
                {r.c.name}
                <small className="mono">{r.c.type}</small>
              </span>
            </a>
            <span className="ledger__stack mono">{r.c.stack.slice(0, 3).join(" · ")}</span>
            <span className="ledger__meter" aria-hidden="true">
              <i />
            </span>
            <span className="ledger__usd">
              <Money usd={r.usd} />
            </span>
            <button
              type="button"
              className="ledger__price mono"
              onClick={(e) => {
                store.set({ quote: presetQuote(r.c.preset, r.c.name) });
                go("/pricing#quote", { x: e.clientX, y: e.clientY });
              }}
            >
              Price one like it <Arrow dir="right" />
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
