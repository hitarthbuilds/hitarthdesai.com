/* A field note as the index draws it. The posts themselves are the Markdown files in content/blog. */
export type Note = { slug: string; title: string; date: string; min: number; excerpt: string; series: "seerflow" | "llm"; cover: string; thumb: string; alt: string };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/* "2026-03-09" → "9 Mar 2026". Written out by hand so the server and the browser always agree. */
export const day = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
};
