import "server-only";
import { q } from "./db";

/** Everything the engine can be tuned with from /admin/settings. */
export type Settings = {
  /** Sending stops while paused; finding and drafting carry on. */
  paused: boolean;
  /** Queue every good lead with an address automatically; off means you approve each one. */
  autoQueue: boolean;
  /** Most emails (first touches and follow-ups) sent in any 24 hours. */
  dailyCap: number;
  /** Most emails sent per engine run (runs every 15 minutes). */
  perRun: number;
  /** Leads scoring below this are kept but never emailed. */
  minScore: number;
  /** Days after the previous email that each follow-up goes out. Empty means no follow-ups. */
  followUpDays: number[];
  /** Sending hours, in UTC (13–21 covers European afternoons and US mornings). */
  windowStartUtc: number;
  windowEndUtc: number;
  /** Skip Saturdays and Sundays (UTC). */
  weekdaysOnly: boolean;
  /** Countries whose companies are never contacted. */
  excludeCountries: string[];
  /** A job post must mention one of these to be considered at all. */
  keywords: string[];
  /** Most leads the AI scores and writes emails for per day (free, or about 5 cents each with Claude). */
  draftsPerDay: number;
  /** Most Claude web searches for a missing contact email per day (about 10 cents each; Claude only). */
  webLookupsPerDay: number;
  /** What you're offering. The AI builds every email around this. */
  offer: string;
  /** Added under every email, above the unsubscribe line. */
  signature: string;
  /** Postal address in the footer; US law (CAN-SPAM) asks for one in commercial email. */
  postalAddress: string;
  /** What you want to earn a month, in rupees. */
  monthlyGoal: number;
};

export const DEFAULTS: Settings = {
  paused: true,
  autoQueue: true,
  dailyCap: 30,
  perRun: 3,
  minScore: 70,
  followUpDays: [4, 9],
  windowStartUtc: 13,
  windowEndUtc: 21,
  weekdaysOnly: true,
  excludeCountries: ["India"],
  keywords: [
    // Websites, landing pages, SaaS and web apps
    "website",
    "landing page",
    "web app",
    "web developer",
    "frontend",
    "front-end",
    "full stack",
    "full-stack",
    "fullstack",
    "SaaS",
    "MVP",
    "React",
    "Next.js",
    "TypeScript",
    "JavaScript",
    "Node.js",
    "Vue",
    "Webflow",
    "WordPress",
    "Shopify",
    // Mobile apps
    "mobile app",
    "iOS",
    "Android",
    "React Native",
    "Flutter",
    // AI and data
    "AI",
    "ML",
    "LLM",
    "GenAI",
    "machine learning",
    "RAG",
    "agent",
    "agentic",
    "NLP",
    "data engineer",
    "Python",
    // Posts open to outside help
    "freelance",
    "contract",
    "contractor",
  ],
  draftsPerDay: 80,
  webLookupsPerDay: 10,
  offer:
    "Remote contract development for startups and small teams: websites and landing pages, SaaS products and web apps (front end, back end and database), mobile apps, and AI features such as agents, document extraction and RAG. Usually a scoped project or a few days a week alongside an existing team, with overlap into US or European working hours.",
  signature: "Hitarth Desai\nWebsites, SaaS, apps and AI · hitarthdesai.com\nlinkedin.com/in/hitarth-desai10",
  postalAddress: "Surat, Gujarat, India",
  monthlyGoal: 1_000_000,
};

export async function getSettings(): Promise<Settings> {
  const rows = await q<{ value: Partial<Settings> }>(`select value from settings where key = 'engine'`);
  return { ...DEFAULTS, ...(rows[0]?.value ?? {}) };
}

export async function saveSettings(patch: Partial<Settings>) {
  const next = { ...(await getSettings()), ...patch };
  await q(
    `insert into settings (key, value) values ('engine', $1::jsonb)
     on conflict (key) do update set value = excluded.value`,
    [JSON.stringify(next)],
  );
  return next;
}

/** Small key/value state the engine keeps between runs (last discovery time and so on). */
export async function getState<T>(key: string): Promise<T | null> {
  const rows = await q<{ value: T }>(`select value from settings where key = $1`, [`state:${key}`]);
  return rows[0]?.value ?? null;
}

export async function setState(key: string, value: unknown) {
  await q(
    `insert into settings (key, value) values ($1, $2::jsonb)
     on conflict (key) do update set value = excluded.value`,
    [`state:${key}`, JSON.stringify(value)],
  );
}
