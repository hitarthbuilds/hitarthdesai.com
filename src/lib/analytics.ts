import { GTM_ID } from "@/lib/site";

/**
 * GA4 custom events. Each call becomes a gtag('event') command in the Tag Manager dataLayer;
 * the Google tag inside GTM-MZBP685D forwards it to G-QMGJ76KDX5, so nothing needs configuring
 * in Tag Manager. In development the events are logged to the console instead of sent.
 */
export type EventParams = Record<string, string | number | undefined>;

type W = Window & { dataLayer?: unknown[]; google_tag_manager?: Record<string, unknown> };

const pending: [string, Record<string, string | number>][] = [];
let polling = false;
let gaveUp = false;

export function track(event: string, params: EventParams = {}) {
  const clean: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === "") continue;
    clean[k] = typeof v === "string" ? v.slice(0, 100) : v; // GA4 drops longer values
  }
  if (process.env.NODE_ENV === "development") {
    console.info("[ga4]", event, clean);
    return;
  }
  pending.push([event, clean]);
  flush();
}

/**
 * Events raised before GTM has loaded wait for it. If it never loads (an ad blocker, say),
 * they are dropped after 20 s and later events are discarded straight away.
 */
function flush() {
  if (send()) return;
  if (gaveUp) {
    pending.length = 0;
    return;
  }
  if (polling) return;
  polling = true;
  let waited = 0;
  const poll = () => {
    if (send()) {
      polling = false;
      return;
    }
    waited += 250;
    if (waited >= 20_000) {
      gaveUp = true;
      polling = false;
      pending.length = 0;
      return;
    }
    setTimeout(poll, 250);
  };
  setTimeout(poll, 250);
}

function send() {
  const w = window as W;
  if (!w.google_tag_manager?.[GTM_ID] || !w.dataLayer) return false;
  for (const [event, params] of pending.splice(0)) gtag("event", event, params);
  return true;
}

// gtag must push the real `arguments` object: GTM only treats an Arguments object as a gtag command.
function gtag(..._args: unknown[]) {
  // eslint-disable-next-line prefer-rest-params
  (window as W).dataLayer!.push(arguments);
}
