import { LIVE } from "@/content/live";

const COUNT = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"];
const NEXT = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth", "thirteenth"];

/**
 * The ask, on the one red ground of a page: how many sites are live (counted from LIVE), and that
 * the next one could be the reader's. Its button opens the contact form. `lead` replaces the first
 * line on a page that has already said the count.
 */
export function Pitch({ from = "pitch", lead }: { from?: string; lead?: string }) {
  const n = LIVE.length;
  return (
    <section className="sec sheet pitch" id="pitch" data-tone="red" aria-labelledby="pitch-title">
      <p className="mono kick pitch-kick">
        <b>{String(n).padStart(2, "0")} sites live today</b>
        <span>Remote · worldwide</span>
      </p>
      <h2 className="pitch-title dx" id="pitch-title" data-reveal="words">
        <span className="w">
          <span className="wi">
            {lead ?? `${COUNT[n] ?? n} sites, all live`}
            <i className="dot">.</i>
          </span>
        </span>
        <span className="w">
          <span className="wi" style={{ "--i": 2 } as React.CSSProperties}>
            Yours could be
          </span>
        </span>
        <span className="w">
          <span className="wi" style={{ "--i": 4 } as React.CSSProperties}>
            the{" "}
            <span className="mk">
              {NEXT[n] ?? "next"}
              <i className="dot">.</i>
            </span>
          </span>
        </span>
      </h2>
      <div className="pitch-cta" data-reveal="up">
        <a className="btn btn--hi" href={`/contact?from=${from}`} data-track="contact_click" data-track-method="form">
          <span className="roll">
            <span>Start a project</span>
            <span aria-hidden="true">Start a project</span>
          </span>
          <i aria-hidden="true">→</i>
        </a>
        <a className="lnk" href="/pricing">
          See the two plans <i aria-hidden="true">↗</i>
        </a>
      </div>
    </section>
  );
}
