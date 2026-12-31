"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type BriefOption = { key: string; label: string; short?: string; say: string };

const WHEN = [
  { key: "now", label: "This month", short: "This month", say: "Starting this month" },
  { key: "soon", label: "In 1–3 months", short: "1–3 months", say: "Starting in 1–3 months" },
  { key: "exploring", label: "Just exploring", short: "Exploring", say: "Just exploring for now" },
];
const LEVELS = ["Cold", "Warming up", "Warming up", "Hot", "Hot", "White hot", "White hot"];
const FULL = 6;
/** The line this component writes at the top of the message, so it can find and replace its own words. */
const OPENER = /^Looking for: [^\n]*\.\n*/;

/** What a link elsewhere on the site asked for: `brief:websites,care-plan;m=12`, `service:saas`, `plan:landing-page`. */
function asked(from: string, valid: Set<string>) {
  const [head, ...rest] = from.split(";");
  const m = /^(?:brief|service|plan):(.+)$/.exec(head);
  const picks = m ? [...new Set(m[1].split(","))].filter((k) => valid.has(k)) : [];
  const months = rest.map((r) => /^m=(\d{1,2})$/.exec(r)).find(Boolean);
  return { picks, months: months ? Math.min(24, Number(months[1])) : 0 };
}

/**
 * The top of the enquiry card: tap what you need and when, and the words land in the form below, so
 * the first step is a tap, not a blank box. A gauge heats up as the brief fills in, and the card and
 * its Send button warm with it (contact.css reads data-heat). The form itself is untouched: this only
 * writes into its message and timeline fields, the same as typing would.
 */
export function BriefBuilder({ from, options }: { from: string; options: BriefOption[] }) {
  const root = useRef<HTMLDivElement>(null);
  const gauge = useRef<HTMLSpanElement>(null);
  const [picks, setPicks] = useState<string[]>([]);
  const [months, setMonths] = useState(0);
  const [when, setWhen] = useState("");
  const [heat, setHeat] = useState(0);
  const [missing, setMissing] = useState("picks");
  const [name, setName] = useState("");
  const [sent, setSent] = useState(false);
  const wroteWhen = useRef("");
  const hottest = useRef(0);

  const card = () => root.current?.closest<HTMLElement>(".ct-card") ?? null;
  const field = (id: string) => card()?.querySelector<HTMLInputElement | HTMLTextAreaElement>(`#${id}`) ?? null;

  const measure = useCallback(() => {
    const value = (id: string) => (field(id)?.value ?? "").trim();
    const message = value("message");
    const body = message.replace(OPENER, "").trim();
    const checks: [string, boolean][] = [
      ["picks", OPENER.test(message) || body.length >= 30],
      ["name", !!value("name")],
      ["email", /^\S+@\S+\.\S{2,}$/.test(value("email"))],
      ["some", body.length >= 30],
      ["more", body.length >= 140],
      ["when", !!value("budget")],
    ];
    const level = checks.filter(([, ok]) => ok).length;
    setHeat(level);
    setMissing(checks.find(([, ok]) => !ok)?.[0] ?? "");
    setName(value("name").split(/\s+/)[0].slice(0, 24));
    const el = card();
    if (el) el.dataset.heat = String(level);
    hottest.current = level;
  }, []);

  // Start from whatever the link that brought them here asked for.
  useEffect(() => {
    const start = asked(from, new Set(options.map((o) => o.key)));
    if (start.picks.length) setPicks(start.picks);
    if (start.months) setMonths(start.months);
  }, [from, options]);

  // Typing in the form moves the gauge; the form being replaced by its thank-you ends the brief.
  useEffect(() => {
    const el = card();
    if (!el) return;
    el.addEventListener("input", measure);
    const seen = new MutationObserver(() => {
      const done = !!el.querySelector(".enquiry-sent");
      setSent(done);
      if (done) delete el.dataset.heat;
      else measure();
    });
    seen.observe(el, { childList: true, subtree: true });
    measure();
    return () => {
      el.removeEventListener("input", measure);
      seen.disconnect();
      delete el.dataset.heat;
    };
  }, [measure]);

  // What was tapped, written as the first line of the message.
  useEffect(() => {
    const box = field("message");
    if (!box) return;
    const say = (key: string) => {
      const o = options.find((x) => x.key === key);
      if (!o) return "";
      return key === "care-plan" && months ? o.say.replace(")", `, ${months} months)`) : o.say;
    };
    const line = picks.length ? `Looking for: ${picks.map(say).filter(Boolean).join(", ")}.\n\n` : "";
    const rest = box.value.replace(OPENER, "");
    const next = line + rest;
    if (next !== box.value) box.value = next;
    measure();
  }, [picks, months, options, measure]);

  // When they want it, written into the timeline field unless they have typed their own.
  useEffect(() => {
    const box = field("budget");
    if (!box) return;
    const say = WHEN.find((w) => w.key === when)?.say ?? "";
    if (!box.value.trim() || box.value === wroteWhen.current) {
      box.value = say;
      wroteWhen.current = say;
    }
    measure();
  }, [when, measure]);

  const toggle = (key: string) => setPicks((now) => (now.includes(key) ? now.filter((k) => k !== key) : key === "unsure" ? ["unsure"] : [...now.filter((k) => k !== "unsure"), key]));

  const NUDGE: Record<string, string> = {
    picks: "Start with a tap: what do you need?",
    name: "Now your name",
    email: "And an email I can reply to",
    some: "Say a little about it",
    more: "A few more lines make the first reply better",
    when: "Last thing: when do you want it?",
    "": "That’s a proper brief. Send it.",
  };

  return (
    <div className="bb" ref={root} data-sent={sent ? "" : undefined}>
      <p className="mono ct-card-top">
        <b>
          Project enquiry{name && <span className="bb-name"> · {name}</span>}
        </b>
        <span className="bb-gauge" ref={gauge} role="img" aria-label={`Brief: ${LEVELS[heat].toLowerCase()}, ${heat} of ${FULL}`}>
          {Array.from({ length: FULL }, (_, i) => (
            <i key={i} data-on={i < heat ? "" : undefined} />
          ))}
          <em>{LEVELS[heat]}</em>
        </span>
      </p>
      <div className="bb-build">
        <p className="bb-nudge" aria-live="polite">
          {NUDGE[missing]}
        </p>
        <div className="bb-chips" role="group" aria-label="What do you need?">
          {options.map((o) => (
            <button key={o.key} type="button" aria-pressed={picks.includes(o.key)} onClick={() => toggle(o.key)} data-track="ui_click" data-track-control={`brief_${o.key}`}>
              <span className="bb-long">{o.label}</span>
              <span className="bb-short">{o.short ?? o.label}</span>
            </button>
          ))}
        </div>
        <div className="bb-chips bb-chips--when" role="group" aria-label="When do you want it?">
          <span className="mono">When</span>
          {WHEN.map((w) => (
            <button key={w.key} type="button" aria-pressed={when === w.key} onClick={() => setWhen((now) => (now === w.key ? "" : w.key))} data-track="ui_click" data-track-control={`brief_when_${w.key}`}>
              <span className="bb-long">{w.label}</span>
              <span className="bb-short">{w.short}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
