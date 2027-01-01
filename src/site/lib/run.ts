/*
  The running-cost sum for an AI agent, on its own so the calculator in the browser carries nothing else.
  The example it opens on is made-up traffic and example token prices; the page says so beside them.
*/
export const RUN = { perDay: 500, calls: 4, tokIn: 3000, tokOut: 500, priceIn: 3, priceOut: 15 };
export const runMonthly = (r: typeof RUN) => (r.perDay * 30 * r.calls * (r.tokIn * r.priceIn + r.tokOut * r.priceOut)) / 1e6;

/* Where a page leaves text for the enquiry form to open with (components/EnquiryForm.tsx reads it once and clears it). */
export const BRIEF_KEY = "hd-brief";
