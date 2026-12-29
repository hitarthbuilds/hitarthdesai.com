"use client";

import { useActionState, useEffect } from "react";
import { track } from "@/lib/analytics";
import { sendEnquiry, type EnquiryState } from "./actions";

const START: EnquiryState = { sent: false, error: "", values: {} };

export function EnquiryForm({ from }: { from: string }) {
  const [state, action, pending] = useActionState(sendEnquiry, START);
  useEffect(() => {
    if (state.sent) track("generate_lead", { method: "form", content_id: from });
  }, [state.sent, from]);

  if (state.sent) {
    return (
      <p className="enquiry-sent" role="status">
        Thanks, your message reached me. I’ll reply by email.
      </p>
    );
  }
  const { values } = state;
  return (
    <form action={action} className="enquiry-form">
      <input type="hidden" name="page" value={from} />
      <div className="enquiry-trap" aria-hidden="true">
        <label htmlFor="company_fax">Leave this empty</label>
        <input id="company_fax" name="company_fax" tabIndex={-1} autoComplete="off" />
      </div>
      <label htmlFor="name">Your name</label>
      <input id="name" name="name" autoComplete="name" required maxLength={100} defaultValue={values.name} />
      <label htmlFor="email">Email</label>
      <input id="email" name="email" type="email" autoComplete="email" required maxLength={200} defaultValue={values.email} />
      <label htmlFor="message">What do you need built?</label>
      <textarea id="message" name="message" required minLength={10} maxLength={4000} rows={6} defaultValue={values.message} />
      <label htmlFor="budget">Budget or timeline (optional)</label>
      <input id="budget" name="budget" maxLength={120} defaultValue={values.budget} />
      {state.error && (
        <p className="enquiry-error" role="alert">
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} data-track="ui_click" data-track-control="send_enquiry">
        {pending ? "Sending…" : "Send"}
      </button>
    </form>
  );
}
