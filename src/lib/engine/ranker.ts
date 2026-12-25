import "server-only";
import { q } from "./db";
import { accuracy, predict, reasons, train, type Example, type Model, type Post } from "./ranker-model";
import { getState, setState } from "./settings";
import type { Lead } from "./store";

/**
 * Learns which job posts turn into work, and puts those first: the AI reads them sooner, and their
 * emails go out sooner. It learns, strongest signal first, from payments, your votes, replies,
 * companies you skipped, emails nobody answered, and (until there's enough of those) the AI's own
 * fit scores. It only changes the order. Whether a company is a good fit is still the AI's call.
 */
type Saved = { at: number; model: Model; accuracy: number | null; examples: number; outcomes: number };
const RETRAIN_MS = 6 * 3_600_000;
/** Below this it isn't clearly better than the fixed order, so it isn't used. */
const MIN_ACCURACY = 0.6;

const trusted = (saved: Saved | null): saved is Saved => (saved?.accuracy ?? 0) >= MIN_ACCURACY;

type Row = { id: string; source: string; role: string | null; location: string | null; description: string; has_email: boolean };
const COLUMNS = `l.id, l.source, l.role, l.location, left(l.description, 4000) as description, cardinality(l.found_emails) > 0 as has_email`;
const toPost = (row: Row): Post => ({ ...row, hasEmail: row.has_email });

type Labelled = Row & { signal: string; score: number | null };

function label(row: Labelled, minScore: number): Example | null {
  const as = (y: 0 | 1, weight: number): Example => ({ ...toPost(row), y, weight });
  switch (row.signal) {
    case "paid":
      return as(1, 4);
    case "up":
      return as(1, 2);
    case "down":
      return as(0, 2);
    case "replied":
      return as(1, 2);
    case "declined":
      return as(0, 1);
    case "silent":
      return as(0, 0.3);
    default:
      return row.score == null ? null : as(row.score >= minScore ? 1 : 0, 0.5);
  }
}

/** Retrains when due and ranks the posts still waiting. True when the ranking is good enough to use. */
export async function updateRanking(minScore: number): Promise<boolean> {
  let saved = await getState<Saved>("ranker");
  const due = !saved || Date.now() - saved.at > RETRAIN_MS;
  if (due) {
    const rows = await q<Labelled>(
      `select ${COLUMNS}, l.score,
              case when exists (select 1 from payments p where p.lead_id = l.id) then 'paid'
                   when l.vote = 1 then 'up'
                   when l.vote = -1 then 'down'
                   when l.status = 'replied' then 'replied'
                   when l.status in ('skipped', 'unsubscribed') then 'declined'
                   when l.status = 'done' and l.updated_at < now() - interval '7 days' then 'silent'
                   else 'ai' end as signal
       from leads l
       where l.score is not null or l.vote is not null or l.status in ('replied', 'skipped')
       order by l.updated_at desc
       limit 2500`,
    );
    const examples = rows.map((row) => label(row, minScore)).filter((e) => e !== null);
    saved = {
      at: Date.now(),
      model: train(examples),
      accuracy: accuracy(examples),
      examples: examples.length,
      outcomes: rows.filter((row) => row.signal !== "ai").length,
    };
    await setState("ranker", saved);
  }
  if (!trusted(saved)) return false;

  const waiting = await q<Row>(
    `select ${COLUMNS} from leads l where l.status in ('new', 'ready', 'queued') and ($1 or l.match is null) order by l.id desc limit 2000`,
    [due],
  );
  const { model } = saved;
  const ranks = waiting.map((row) => ({ id: row.id, match: predict(model, toPost(row)) }));
  for (let i = 0; i < ranks.length; i += 500) {
    await q(
      `update leads l set match = x.match from jsonb_to_recordset($1::jsonb) as x(id bigint, match real) where l.id = x.id`,
      [JSON.stringify(ranks.slice(i, i + 500))],
    );
  }
  return true;
}

/** One sentence for Home on what the model knows and whether it's in use. */
export async function rankerStatus() {
  const saved = await getState<Saved>("ranker");
  if (!saved) return "The learned ranking trains itself on the next run (within 15 minutes).";
  const from = `${saved.examples} posts, ${saved.outcomes} of them from your own replies, votes and skips and the rest from the AI’s scores`;
  if (saved.accuracy == null) return `The learned ranking needs more examples before it’s used. So far: ${from}.`;
  const right = `picks the better of two posts ${Math.round(saved.accuracy * 100)}% of the time (50% would be guessing)`;
  return trusted(saved)
    ? `The learned ranking is choosing who to go after first. In tests it ${right}. Learned from ${from}.`
    : `The learned ranking isn’t good enough to use yet: it ${right}. Learned from ${from}.`;
}

export async function explainLead(lead: Lead) {
  const saved = await getState<Saved>("ranker");
  if (!trusted(saved)) return "still learning";
  const post: Post = { ...lead, description: lead.description.slice(0, 4000), hasEmail: lead.found_emails.length > 0 };
  const high = predict(saved.model, post) >= 0.5;
  const why = reasons(saved.model, post, high ? 1 : -1);
  return `${high ? "Go after it early" : "Lower priority"}${why.length ? `, because of: ${why.join(", ")}` : ""}`;
}
