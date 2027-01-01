"use client";

import { useMemo, useState } from "react";
import { extract, samples } from "@/site/lib/extract";

/* Colour a pretty-printed JSON string: keys, strings, numbers and literals. */
function paint(json: string) {
  const parts: { text: string; cls?: string }[] = [];
  const re = /("(?:[^"\\]|\\.)*")(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(json))) {
    if (m.index > last) parts.push({ text: json.slice(last, m.index) });
    if (m[1]) {
      parts.push({ text: m[1], cls: m[2] ? "k" : "s" });
      if (m[2]) parts.push({ text: m[2] });
    } else {
      parts.push({ text: m[0], cls: "n" });
    }
    last = re.lastIndex;
  }
  if (last < json.length) parts.push({ text: json.slice(last) });
  return parts;
}

/* A working sketch of confident-extract's idea, running in the visitor's tab. */
export default function ExtractDemo() {
  const [sample, setSample] = useState<string | null>("chatty");
  const [text, setText] = useState(samples.chatty.text);

  const { result, micros } = useMemo(() => {
    const result = extract(text);
    let micros = 0;
    if (typeof performance !== "undefined") {
      const runs = 120;
      const t0 = performance.now();
      for (let i = 0; i < runs; i++) extract(text);
      micros = ((performance.now() - t0) / runs) * 1000;
    }
    return { result, micros };
  }, [text]);

  return (
    <article className="demo" aria-labelledby="demo-title" data-reveal="">
      <header className="demo__head">
        <div>
          <p className="eyebrow mono">
            <span>
              <b>Try it</b> Runs in this tab
            </span>
          </p>
          <h3 className="demo__title" id="demo-title">
            Zero <em>round-trips.</em>
          </h3>
        </div>
        <p className="demo__blurb">
          Paste the kind of almost-JSON a model returns. This repairs it with no model call and scores how much it had to fix. It is a browser sketch of the idea behind{" "}
          <a href="https://pypi.org/project/confident-extract/" target="_blank" rel="noopener noreferrer">
            confident-extract
          </a>
          ; the library itself is Python.
        </p>
      </header>

      <div className="demo__window">
        <div className="demo__chrome mono">
          <span className="frame__dots" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <div className="demo__presets" role="group" aria-label="Sample inputs">
            {Object.entries(samples).map(([id, s]) => (
              <button
                key={id}
                type="button"
                className={sample === id ? "is-on" : ""}
                aria-pressed={sample === id}
                onClick={() => {
                  setSample(id);
                  setText(s.text);
                }}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        <div className="demo__panes">
          <div className="pane">
            <label className="pane__bar mono" htmlFor="demo-in">
              <span>model_output.txt</span>
              <span>editable</span>
            </label>
            <textarea
              id="demo-in"
              spellCheck={false}
              autoComplete="off"
              autoCapitalize="off"
              value={text}
              data-lenis-prevent=""
              onChange={(e) => {
                setText(e.target.value);
                setSample(null);
              }}
            />
          </div>

          <div className="pane pane--out">
            <p className="pane__bar mono">
              <span>result.data</span>
              <span suppressHydrationWarning>≈ {micros < 10 ? micros.toFixed(1) : Math.round(micros)} µs per run</span>
            </p>
            <pre id="demo-out" tabIndex={0} aria-live="polite" data-lenis-prevent="">
              {result.ok ? (
                paint(JSON.stringify(result.data, null, 2)).map((p, i) =>
                  p.cls ? (
                    <span className={p.cls} key={i}>
                      {p.text}
                    </span>
                  ) : (
                    p.text
                  ),
                )
              ) : (
                <span className="err">{result.error}</span>
              )}
            </pre>
            <div className="verdict">
              <div className="verdict__score">
                <span className="mono">confidence</span>
                <b>{result.score.toFixed(2)}</b>
                <span className="verdict__label mono" data-l={result.label}>
                  {result.label}
                </span>
              </div>
              <div className="verdict__bar" aria-hidden="true">
                <i data-l={result.label} style={{ width: `${Math.round(result.score * 100)}%` }} />
              </div>
              <p className="verdict__trace mono">
                {result.trace.length ? result.trace.map((t) => <span key={t}>{t}</span>) : result.ok ? <span>no repairs needed</span> : null}
              </p>
            </div>
          </div>
        </div>

        <p className="demo__install mono">
          <span>$</span> pip install confident-extract
        </p>
      </div>
    </article>
  );
}
