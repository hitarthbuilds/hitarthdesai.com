"use client";
import { browserSupportsWebAuthn, startAuthentication, startRegistration } from "@simplewebauthn/browser";
import { useEffect, useState } from "react";
import { passkeyEnrol, passkeyEnrolOptions, passkeySignIn, passkeySignInOptions } from "./actions";

/** Creates a passkey on this device. The setup code is only needed for the very first one. */
async function enrol(code: string) {
  const start = await passkeyEnrolOptions(code);
  if (!start.ok) return start.error;
  const done = await passkeyEnrol(await startRegistration({ optionsJSON: start.options }), code);
  return done.ok ? null : done.error;
}

async function signIn() {
  const start = await passkeySignInOptions();
  if (!start.ok) return start.error;
  const done = await passkeySignIn(await startAuthentication({ optionsJSON: start.options }));
  return done.ok ? null : done.error;
}

/** Runs one of the two above, turning the browser's own refusals into a sentence. */
function useDoor(then: string) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [supported, setSupported] = useState(true);
  useEffect(() => setSupported(browserSupportsWebAuthn()), []);
  const run = async (work: () => Promise<string | null>) => {
    setBusy(true);
    setError("");
    try {
      const problem = await work();
      if (!problem) return window.location.assign(then);
      setError(problem);
    } catch (e) {
      const name = e instanceof Error ? e.name : "";
      setError(name === "NotAllowedError" || name === "AbortError" ? "Cancelled." : name === "InvalidStateError" ? "This device already holds a passkey for the panel." : "That didn’t work. Try again.");
    }
    setBusy(false);
  };
  return { busy, error: supported ? error : "This browser can’t use passkeys.", supported, run };
}

/** The arrow at the end of the sign-in button; it turns while the device is being asked. */
function Go() {
  return (
    <i aria-hidden="true">
      <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square">
        <path d="M3 12h17M13.5 5.5 20 12l-6.5 6.5" />
      </svg>
    </i>
  );
}

/** The sign-in page: one button, or, before any passkey exists, the setup code and a button to make the first. */
export function PasskeyDoor({ first }: { first: boolean }) {
  const { busy, error, supported, run } = useDoor("/admin");
  const [code, setCode] = useState("");
  return (
    <>
      {error && (
        <div className="notice notice-bad" role="alert">
          {error}
        </div>
      )}
      {first ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void run(() => enrol(code));
          }}
        >
          <label htmlFor="setup-code">Setup code</label>
          <input id="setup-code" type="password" autoComplete="off" required autoFocus value={code} onChange={(event) => setCode(event.target.value)} />
          <button className="door" type="submit" disabled={busy || !supported} aria-busy={busy || undefined}>
            <span>{busy ? "Waiting for your device…" : "Create passkey"}</span>
            <Go />
          </button>
        </form>
      ) : (
        <button className="door" type="button" disabled={busy || !supported} aria-busy={busy || undefined} onClick={() => void run(signIn)}>
          <span>{busy ? "Waiting for your device…" : "Sign in with passkey"}</span>
          <Go />
        </button>
      )}
    </>
  );
}

/** In Settings, for someone already signed in: adds this device's passkey as the second one. */
export function AddPasskey() {
  const { busy, error, supported, run } = useDoor(`/admin/settings?ok=${encodeURIComponent("Passkey added.")}`);
  return (
    <>
      <button className="btn btn-primary" type="button" disabled={busy || !supported} aria-busy={busy || undefined} onClick={() => void run(() => enrol(""))}>
        {busy ? "Waiting for your device…" : "Add a passkey on this device"}
      </button>
      {error && (
        <span className="bad-text small" role="alert">
          {error}
        </span>
      )}
    </>
  );
}
