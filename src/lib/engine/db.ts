import "server-only";
import { neon, type NeonQueryFunction } from "@neondatabase/serverless";

/**
 * Neon Postgres over HTTP. Every query is its own request, so there are no open connections to
 * manage in serverless functions. DATABASE_URL comes from the Neon integration on Vercel.
 */
let client: NeonQueryFunction<false, false> | null = null;

export function db() {
  if (!client) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set");
    client = neon(url);
  }
  return client;
}

/** Runs a parameterised query and returns its rows. */
export async function q<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  await ensureSchema();
  return (await db().query(text, params)) as T[];
}

const SCHEMA = [
  `create table if not exists leads (
    id bigserial primary key,
    source text not null,
    source_id text not null,
    company text not null,
    role text,
    location text,
    url text,
    company_url text,
    domain text,
    description text not null default '',
    found_emails text[] not null default '{}',
    contact_email text,
    contact_name text,
    country text,
    score int,
    reason text,
    status text not null default 'new',
    posted_at timestamptz,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (source, source_id)
  )`,
  `alter table leads add column if not exists qualified_at timestamptz`,
  `alter table leads add column if not exists looked_up_at timestamptz`,
  `alter table leads add column if not exists email_check text`,
  `alter table leads add column if not exists email_check_note text`,
  `alter table leads add column if not exists email_checked_at timestamptz`,
  // What the ranking model (ranker.ts) makes of a lead, 0 to 1, and your own thumbs up or down (1 or -1).
  `alter table leads add column if not exists match real`,
  `alter table leads add column if not exists vote int`,
  `create index if not exists leads_status_idx on leads (status, created_at desc)`,
  `create index if not exists leads_domain_idx on leads (domain)`,
  `create table if not exists emails (
    id bigserial primary key,
    lead_id bigint not null references leads (id) on delete cascade,
    step int not null,
    to_email text not null,
    subject text not null,
    body text not null,
    status text not null default 'scheduled',
    send_after timestamptz not null default 'infinity',
    sent_at timestamptz,
    message_id text,
    error text,
    created_at timestamptz not null default now(),
    unique (lead_id, step)
  )`,
  `create index if not exists emails_due_idx on emails (status, send_after)`,
  `create table if not exists payments (
    id bigserial primary key,
    lead_id bigint not null references leads (id) on delete cascade,
    amount int not null,
    paid_at timestamptz not null default now()
  )`,
  // Payments from clients who didn't come through outreach have a name instead of a lead.
  `alter table payments alter column lead_id drop not null`,
  `alter table payments add column if not exists client text`,
  // Which mailbox sent an email; null means Gmail, from before there were two.
  `alter table emails add column if not exists sent_from text`,
  // Tagged links to share (/go/<code>), made on the Visitors page.
  `create table if not exists links (
    code text primary key,
    place text not null,
    medium text not null,
    path text not null,
    note text,
    created_at timestamptz not null default now()
  )`,
  `create table if not exists enquiries (
    id bigserial primary key,
    name text not null,
    email text not null,
    message text not null,
    budget text,
    country text,
    page text,
    done boolean not null default false,
    created_at timestamptz not null default now()
  )`,
  `create table if not exists suppressions (
    email text primary key,
    reason text not null,
    created_at timestamptz not null default now()
  )`,
  `create table if not exists settings (key text primary key, value jsonb not null)`,
  `create table if not exists runs (
    id bigserial primary key,
    kind text not null,
    started_at timestamptz not null default now(),
    finished_at timestamptz,
    summary text,
    error text
  )`,
  `create table if not exists locks (name text primary key, until timestamptz not null)`,
  `create table if not exists login_failures (at timestamptz not null default now())`,
];

let ready: Promise<void> | null = null;

/** Creates the tables on first use. Safe to run any number of times. */
export function ensureSchema() {
  ready ??= (async () => {
    for (const statement of SCHEMA) await db().query(statement);
  })().catch((error) => {
    ready = null;
    throw error;
  });
  return ready;
}

/** Takes a named lock for `seconds`, or returns false if someone else holds it. */
export async function acquireLock(name: string, seconds: number) {
  const rows = await q(
    `insert into locks (name, until) values ($1, now() + make_interval(secs => $2))
     on conflict (name) do update set until = excluded.until where locks.until < now()
     returning name`,
    [name, seconds],
  );
  return rows.length > 0;
}

export async function releaseLock(name: string) {
  await q(`delete from locks where name = $1`, [name]);
}

/** Records the start of an engine run; call the returned function with a summary when it ends. */
export async function startRun(kind: string) {
  const [row] = await q<{ id: string }>(`insert into runs (kind) values ($1) returning id`, [kind]);
  return async (summary: string, error?: unknown) => {
    await q(`update runs set finished_at = now(), summary = $2, error = $3 where id = $1`, [
      row.id,
      summary,
      error ? String(error instanceof Error ? error.message : error).slice(0, 2000) : null,
    ]);
  };
}
