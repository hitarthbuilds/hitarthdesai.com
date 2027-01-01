import type { Metadata } from "next";
import { readUnsubscribeToken } from "@/lib/engine/tokens";
import { unsubscribe } from "./actions";
import "@/styles/admin.css";

export const metadata: Metadata = { title: { absolute: "Unsubscribe · Hitarth Desai" }, robots: { index: false, follow: false } };

/**
 * Where the link at the bottom of every outreach email goes. Unsubscribing takes a button press,
 * so link scanners that open the page don't unsubscribe anyone by accident.
 */
export default async function UnsubscribePage({ searchParams }: { searchParams: Promise<{ t?: string; done?: string }> }) {
  const { t, done } = await searchParams;
  const email = readUnsubscribeToken(t);
  return (
    <main className="adm adm-center">
      <section className="card adm-narrow">
        <span className="adm-mark" aria-hidden="true">
          H
        </span>
        {!email ? (
          <>
            <h1>Link not recognised</h1>
            <p>This unsubscribe link is incomplete. Reply to the email with “unsubscribe” and you’ll be removed by hand.</p>
          </>
        ) : done ? (
          <>
            <h1>You’re unsubscribed</h1>
            <p>
              <strong>{email}</strong> won’t get any more emails from Hitarth Desai. Sorry for the interruption.
            </p>
          </>
        ) : (
          <form action={unsubscribe}>
            <h1>Unsubscribe</h1>
            <p>
              Stop all emails from Hitarth Desai to <strong>{email}</strong>?
            </p>
            <input type="hidden" name="t" value={t} />
            <button className="door" type="submit">
              <span>Unsubscribe</span>
              <i aria-hidden="true">
                <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square">
                  <path d="M3 12h17M13.5 5.5 20 12l-6.5 6.5" />
                </svg>
              </i>
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
