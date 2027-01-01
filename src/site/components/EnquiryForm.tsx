"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { track } from "@/lib/analytics";
import { sendEnquiry, type EnquiryState } from "@/site/actions/enquiry";
import { BRIEF_KEY } from "@/site/lib/run";

const START: EnquiryState = { sent: false, error: "", values: {} };

/* What can be tapped at the top of the form. The keys are the ones links elsewhere on the site ask for (?from=plan:landing-page). */
const WANT = [
  { key: "landing-page", label: "Landing page · $750", say: "Landing page ($750)" },
  { key: "websites", label: "Website", say: "Website" },
  { key: "store", label: "Online store", say: "Online store" },
  { key: "software", label: "Software", say: "Software" },
  { key: "saas", label: "SaaS product", say: "SaaS product" },
  { key: "ai-systems", label: "AI system", say: "AI system" },
  { key: "consultancy", label: "Consultancy", say: "Consultancy" },
  { key: "care-plan", label: "Care plan · $299/mo", say: "Care plan ($299/mo)" },
];
const WHEN = ["This month", "In 1–3 months", "Just exploring"];
/* The line the buttons write at the top of the message, so it can be found and replaced. */
const OPENER = /^Looking for: [^\n]*\.\n*/;
/* Where the price builder leaves its quote for this form to pick up. */
export { BRIEF_KEY };

/* What a link asked for: `plan:landing-page`, `service:saas`, `brief:websites,care-plan`, or `hire:ai-engineer;ai-systems` (the page, then the box). */
function asked(from: string) {
  const m = /^(?:brief|service|plan):([^;]+)/.exec(from) ?? /^(?:hire|cost):[^;]+;([^;]+)/.exec(from);
  const valid = new Set(WANT.map((w) => w.key));
  return m ? [...new Set(m[1].split(","))].filter((k) => valid.has(k)) : [];
}

/*
  The enquiry form. It saves to the admin panel and emails Hitarth (src/site/actions/enquiry.ts).
  Tapping what you need writes the first line for you, so the first step is a tap and not an empty box.
*/
export default function EnquiryForm() {
  const [state, action, pending] = useActionState(sendEnquiry, START);
  const [from, setFrom] = useState("");
  const [picks, setPicks] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [when, setWhen] = useState("");
  const started = useRef(false);

  // Where they came from, and anything the price builder left for them.
  useEffect(() => {
    const f = (new URLSearchParams(window.location.search).get("from") ?? "").slice(0, 200);
    setFrom(f);
    setPicks(asked(f));
    try {
      const brief = sessionStorage.getItem(BRIEF_KEY);
      if (brief) {
        setMessage(brief);
        sessionStorage.removeItem(BRIEF_KEY);
      }
    } catch {
      // Private browsing: nothing was saved, so there is nothing to restore.
    }
  }, []);

  // What was tapped, written as the first line of the message.
  useEffect(() => {
    const say = picks.map((k) => WANT.find((w) => w.key === k)?.say).filter(Boolean);
    const line = say.length ? `Looking for: ${say.join(", ")}.\n\n` : "";
    setMessage((m) => line + m.replace(OPENER, ""));
  }, [picks]);

  // A refused send comes back with what was typed.
  useEffect(() => {
    if (state.error && state.values.message !== undefined) setMessage(state.values.message);
  }, [state]);

  useEffect(() => {
    if (state.sent) track("generate_lead", { method: "form", content_id: from || "/contact" });
  }, [state.sent, from]);

  const begin = () => {
    if (started.current) return;
    started.current = true;
    track("form_start", { form: "enquiry", content_id: from || "/contact" });
  };

  if (state.sent) {
    return (
      <div className="ct-form ct-form--sent" role="status">
        <p className="mono">Sent</p>
        <p className="ct-sent">Thanks. Your message reached me.</p>
        <p>I’ll reply by email. If it’s urgent, LinkedIn is the fastest way to reach me.</p>
      </div>
    );
  }

  const toggle = (key: string) => {
    begin();
    setPicks((p) => (p.includes(key) ? p.filter((k) => k !== key) : [...p, key]));
  };

  return (
    <form action={action} className="ct-form" id="form" onFocus={begin} aria-labelledby="form-title">
      <p className="ct-form__head mono" id="form-title">
        <b>Start a project</b>
        <span>Goes straight to Hitarth</span>
      </p>
      <input type="hidden" name="page" value={from || "/contact"} />
      <div className="ct-trap" aria-hidden="true">
        <label htmlFor="company_fax">Leave this empty</label>
        <input id="company_fax" name="company_fax" tabIndex={-1} autoComplete="off" />
      </div>

      <fieldset className="ct-chips">
        <legend className="mono">What do you need?</legend>
        {WANT.map((w) => (
          <button key={w.key} type="button" aria-pressed={picks.includes(w.key)} onClick={() => toggle(w.key)} data-track="ui_click" data-track-control={`want_${w.key}`}>
            {w.label}
          </button>
        ))}
      </fieldset>

      <div className="ct-row">
        <label>
          <span className="mono">Your name</span>
          <input name="name" autoComplete="name" required maxLength={100} defaultValue={state.values.name} />
        </label>
        <label>
          <span className="mono">Email</span>
          <input name="email" type="email" autoComplete="email" inputMode="email" required maxLength={200} defaultValue={state.values.email} />
        </label>
      </div>
      <label>
        <span className="mono">What are you building?</span>
        <textarea name="message" required minLength={10} maxLength={4000} rows={4} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="A few lines is enough to start." />
      </label>
      <label>
        <span className="mono">Budget or timeline (optional)</span>
        <input name="budget" maxLength={120} value={when} onChange={(e) => setWhen(e.target.value)} />
      </label>
      <p className="ct-when">
        {WHEN.map((w) => (
          <button key={w} type="button" aria-pressed={when === w} onClick={() => setWhen(when === w ? "" : w)}>
            {w}
          </button>
        ))}
      </p>

      {state.error ? (
        <p className="ct-error" role="alert">
          {state.error}
        </p>
      ) : null}
      <button type="submit" className="ct-send" disabled={pending} data-track="ui_click" data-track-control="send_enquiry">
        <span>{pending ? "Sending…" : "Send it"}</span>
        <i aria-hidden="true">→</i>
      </button>
      <p className="ct-fine">What you send is only used to reply to you.</p>
    </form>
  );
}
