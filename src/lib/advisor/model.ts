/**
 * The arithmetic behind "what to do next" on the admin Home page. Nothing in here touches the
 * database or the server, so it can be run and tested on its own; see index.ts for where the
 * numbers come from.
 *
 * Every possible next step is priced the same way: the chance that it turns into money, times what
 * that money would be over the next twelve months. The chances are learned from what has actually
 * happened in the panel (who replied, who paid, which enquiries were won or lost), and the amounts
 * from the payments recorded. Until there is enough of that, each number starts from a guess below
 * and moves towards the real figure as outcomes come in: a guess with weight 8 is outvoted once
 * there are more than 8 real cases.
 */
export const START = {
  /** A cold email gets an answer. */
  reply: { rate: 0.05, weight: 20 },
  /** A company that answered ends up paying. */
  replyToPaid: { rate: 0.15, weight: 8 },
  /** An enquiry from the site's form ends up paying. */
  enquiryToPaid: { rate: 0.25, weight: 8 },
  /** A client who paid for a project also takes a monthly retainer. */
  retainerTaken: { rate: 0.3, weight: 6 },
  /** An address can be found for a good fit that didn't publish one. */
  addressFound: 0.5,
  /** Rupees for one project, and for one month of a retainer. */
  project: { value: 60_000, weight: 2 },
  retainer: { value: 25_000, weight: 2 },
  /** A retainer is counted for this many months. */
  months: 12,
  /** Days after which a waiting enquiry, or a reply left unanswered, is half as likely to pay. */
  enquiryHalfLife: 7,
  replyHalfLife: 14,
} as const;

type Rate = { rate: number; weight: number };
type Amount = { value: number; weight: number };

/** A success rate that starts at the guess and moves to the real one as tries add up. */
export const rate = (wins: number, tries: number, start: Rate) => (wins + start.rate * start.weight) / (tries + start.weight);

/** A typical amount, likewise. */
export const typical = (amounts: number[], start: Amount) =>
  (amounts.reduce((sum, a) => sum + a, 0) + start.value * start.weight) / (amounts.length + start.weight);

/** 1 at day 0, a half after `half` days, a quarter after twice that. */
export const fade = (days: number, half: number) => 0.5 ** (Math.max(0, days) / half);

// ── Who answers a cold email ────────────────────────────────────────────────

export const SOURCES = ["hn", "remoteok", "remotive", "wwr", "jobicy"] as const;
/** The job boards by name. */
export const BOARDS: Record<string, string> = { hn: "Hacker News", remoteok: "Remote OK", remotive: "Remotive", wwr: "We Work Remotely", jobicy: "Jobicy" };
export type LeadFacts = {
  source: string;
  role: string | null;
  /** The AI's fit score, 0 to 100. */
  score: number | null;
  /** The post-ranking model's estimate, 0 to 1 (engine/ranker.ts). */
  match: number | null;
  /** The address was checked and receives email. */
  verified: boolean;
  /** Emailed (or still waiting) within three days of the post going up. */
  fresh: boolean;
};

const KIND: [string, RegExp][] = [
  ["a website job", /\b(website|landing|front[- ]?end|wordpress|webflow|shopify|storefront|marketing site)/i],
  ["a product build", /\b(saas|mvp|full[- ]?stack|web app|dashboard|portal|platform|founding)/i],
  ["an AI job", /(\bAI\b|\bML\b|\bLLM|[Mm]achine [Ll]earning|\bagent|\bRAG\b|\bNLP\b)/],
  ["a mobile app", /\b(ios|android|mobile|react native|flutter)/i],
];
/** The kind of job a post describes, in the reply model's words; null when it is none of them. */
export const kindOf = (role: string | null) => KIND.find(([, pattern]) => pattern.test(role ?? ""))?.[0] ?? null;

/** What each number in a lead's row means, in words, in the order leadRow() returns them. */
export const SIGNALS = ["a high fit score", "a checked address", "the post ranking", ...KIND.map(([name]) => name), "a fresh post", ...SOURCES.map((s) => `found on ${BOARDS[s]}`)];

const clamp = (n: number) => Math.max(-1, Math.min(1, n));

/** A lead as the numbers the reply model reads. */
export function leadRow(lead: LeadFacts): number[] {
  const role = lead.role ?? "";
  return [
    lead.score == null ? 0 : clamp((lead.score - 70) / 30),
    lead.verified ? 1 : 0,
    lead.match == null ? 0 : clamp((lead.match - 0.5) * 2),
    ...KIND.map(([, pattern]) => (pattern.test(role) ? 1 : 0)),
    lead.fresh ? 1 : 0,
    ...SOURCES.map((s) => (lead.source === s ? 1 : 0)),
  ];
}

export type Outcome = { x: number[]; y: 0 | 1 };
export type ReplyModel = { bias: number; weights: number[]; examples: number; replies: number };

const SIGNAL_HOLD = 4;
const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));
const logit = (p: number) => Math.log(p / (1 - p));

/**
 * Logistic regression on the companies already emailed: which kinds answered. It is fitted with a
 * pull towards the starting guess (Newton's method on the penalised likelihood), so with no
 * outcomes it returns exactly the guess, with a handful it barely moves, and only real evidence
 * lets one kind of company be rated above another. The same data always gives the same model.
 */
export function fitReplies(rows: Outcome[], start: Rate = START.reply): ReplyModel {
  const d = rows[0]?.x.length ?? SIGNALS.length;
  const mean = [logit(start.rate), ...new Array<number>(d).fill(0)];
  // The guess counts as `weight` companies at the starting rate. Each signal is held near zero firmly
  // enough that one reply can't make a whole kind of company look good.
  const hold = [start.weight * start.rate * (1 - start.rate), ...new Array<number>(d).fill(SIGNAL_HOLD)];
  let theta = [...mean];

  const loss = (t: number[]) => {
    let total = 0;
    for (const { x, y } of rows) {
      const z = t[0] + x.reduce((sum, v, j) => sum + v * t[j + 1], 0);
      total += Math.log1p(Math.exp(-Math.abs(z))) + Math.max(z, 0) - y * z;
    }
    return total + t.reduce((sum, v, j) => sum + 0.5 * hold[j] * (v - mean[j]) ** 2, 0);
  };

  for (let step = 0; step < 30; step++) {
    const grad = theta.map((v, j) => hold[j] * (v - mean[j]));
    const hess = theta.map((_, i) => theta.map((__, j) => (i === j ? hold[i] : 0)));
    for (const { x, y } of rows) {
      const row = [1, ...x];
      const p = sigmoid(row.reduce((sum, v, j) => sum + v * theta[j], 0));
      const w = p * (1 - p);
      for (let i = 0; i <= d; i++) {
        grad[i] += (p - y) * row[i];
        if (row[i] === 0) continue;
        for (let j = 0; j <= d; j++) hess[i][j] += w * row[i] * row[j];
      }
    }
    const move = solve(hess, grad);
    let scale = 1;
    const before = loss(theta);
    let next = theta.map((v, j) => v - move[j]);
    while (loss(next) > before && scale > 1e-4) {
      scale /= 2;
      next = theta.map((v, j) => v - scale * move[j]);
    }
    const shift = Math.max(...next.map((v, j) => Math.abs(v - theta[j])));
    theta = next;
    if (shift < 1e-7) break;
  }
  const round = (n: number) => Math.round(n * 1e5) / 1e5;
  return { bias: round(theta[0]), weights: theta.slice(1).map(round), examples: rows.length, replies: rows.filter((r) => r.y === 1).length };
}

/** The chance that this lead answers, 0 to 1. */
export const replyChance = (model: ReplyModel, x: number[]) => sigmoid(model.bias + x.reduce((sum, v, j) => sum + v * (model.weights[j] ?? 0), 0));

/** The signals this lead has that most raise its chance, in words. Empty until the model has learned any. */
export function replyReasons(model: ReplyModel, x: number[], limit = 2) {
  return x
    // Only what the lead has: a fit score under 70 is a negative number here, and is not "a high fit score" whatever its weight.
    .map((v, j) => ({ name: SIGNALS[j], pull: Math.max(0, v) * (model.weights[j] ?? 0) }))
    .filter((s) => s.pull > 0.08)
    .sort((a, b) => b.pull - a.pull)
    .slice(0, limit)
    .map((s) => s.name);
}

/** What the model has learned to count for or against a reply, strongest first. `odds` is how many times likelier (above 1) or less likely (below 1). */
export const learnedSignals = (model: ReplyModel) =>
  SIGNALS.map((name, j) => ({ name, odds: Math.exp(model.weights[j] ?? 0) }))
    // Smaller leanings than this aren't worth a line. Larger ones still turn up by chance (with no pattern at all,
    // most histories show one or two), so the Model view calls them learned only once the backtest passes.
    .filter((s) => Math.abs(Math.log(s.odds)) >= 0.3)
    .sort((a, b) => Math.abs(Math.log(b.odds)) - Math.abs(Math.log(a.odds)));

// ── Checking the reply model against what happened ──────────────────────────

/** An emailed company with a known outcome, and when its first email went out. */
export type Dated = Outcome & { at: number };
export type Backtest = {
  /** Companies it was tested on, and how many of them answered. */
  tested: number;
  replies: number;
  /** The third of each block it rated most likely to answer, taken together, against the other two thirds. */
  top: { n: number; replies: number };
  rest: { n: number; replies: number };
  /** The chance, 0 to 1, that those top thirds would hold that many of the replies if the ratings meant nothing. */
  luck: number;
  /** Lowest, middle and highest rated thirds: the chance it gave on average, and how many answered. */
  bands: { n: number; replies: number; said: number }[];
};
/** With fewer settled companies or replies than this, a test would say nothing either way. */
export const ENOUGH = { companies: 60, replies: 8 } as const;

/**
 * Replays history to see whether the ratings would have been right. The companies are put in the
 * order they were emailed and cut into blocks; each block is rated by a model that has only seen
 * the blocks before it, and the ratings are then compared with who really answered. A block's
 * ratings are only ranked against each other: the next block's come from a model that has seen
 * more, so ranking every block together credits the model whenever the reply rate itself rose or
 * fell over the months, whoever it picked. Returns null until there is enough to judge.
 */
export function backtest(rows: Dated[], blocks = 5): Backtest | null {
  if (rows.length < ENOUGH.companies || rows.filter((r) => r.y === 1).length < ENOUGH.replies) return null;
  const sorted = [...rows].sort((a, b) => a.at - b.at);
  const size = Math.ceil(sorted.length / blocks);
  type Rated = { p: number; y: 0 | 1 };
  const count = (list: Rated[]) => ({ n: list.length, replies: list.filter((s) => s.y === 1).length });
  // Lowest, middle and highest rated, each block cut into its own thirds.
  const thirds: Rated[][] = [[], [], []];
  // The chance of each number of replies landing in the top thirds by luck: block by block, added up.
  let byLuck = [1];
  for (let b = 1; b < blocks; b++) {
    const model = fitReplies(sorted.slice(0, b * size));
    const block = sorted
      .slice(b * size, (b + 1) * size)
      .map((r, i) => ({ p: replyChance(model, r.x), y: r.y, i }))
      .sort((one, other) => other.p - one.p || one.i - other.i);
    const cut = Math.ceil(block.length / 3);
    thirds[2].push(...block.slice(0, cut));
    thirds[1].push(...block.slice(cut, 2 * cut));
    thirds[0].push(...block.slice(2 * cut));
    const here = draws(block.length, count(block).replies, cut);
    const sum = new Array<number>(byLuck.length + here.length - 1).fill(0);
    byLuck.forEach((chance, i) => here.forEach((more, j) => (sum[i + j] += chance * more)));
    byLuck = sum;
  }
  const top = count(thirds[2]);
  const rest = count([...thirds[0], ...thirds[1]]);
  const luck = Math.min(1, byLuck.slice(top.replies).reduce((sum, chance) => sum + chance, 0));
  const bands = thirds.map((band) => ({ ...count(band), said: band.length ? band.reduce((sum, s) => sum + s.p, 0) / band.length : 0 }));
  return { tested: top.n + rest.n, replies: top.replies + rest.replies, top, rest, luck, bands };
}

/** "working" once the top-rated thirds hold more of the replies than luck would explain; "not-yet" when they don't; "early" before there is enough to test. */
export type Verdict = "early" | "working" | "not-yet";
export const verdict = (test: Backtest | null): Verdict =>
  !test ? "early" : test.luck < 0.1 && test.top.replies * test.rest.n > test.rest.replies * test.top.n ? "working" : "not-yet";

/** The chance of each count, from 0 up, of the `K` marked items turning up when `n` are drawn from `N` (the hypergeometric distribution). */
function draws(N: number, K: number, n: number) {
  const logFact = [0];
  for (let i = 1; i <= N; i++) logFact.push(logFact[i - 1] + Math.log(i));
  const choose = (a: number, b: number) => (b < 0 || b > a ? -Infinity : logFact[a] - logFact[b] - logFact[a - b]);
  return Array.from({ length: Math.min(K, n) + 1 }, (_, i) => Math.exp(choose(K, i) + choose(N - K, n - i) - choose(N, n)));
}

/** Solves a·x = b for a small symmetric positive-definite matrix (Gaussian elimination with pivoting). */
function solve(a: number[][], b: number[]) {
  const n = b.length;
  const m = a.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(m[r][col]) > Math.abs(m[pivot][col])) pivot = r;
    [m[col], m[pivot]] = [m[pivot], m[col]];
    const head = m[col][col] || 1e-12;
    for (let r = col + 1; r < n; r++) {
      const factor = m[r][col] / head;
      if (!factor) continue;
      for (let c = col; c <= n; c++) m[r][c] -= factor * m[col][c];
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let sum = m[r][n];
    for (let c = r + 1; c < n; c++) sum -= m[r][c] * x[c];
    x[r] = sum / (m[r][r] || 1e-12);
  }
  return x;
}

// ── Pricing a step ──────────────────────────────────────────────────────────

/** What is known about the money so far. */
export type Book = {
  /** Chances, each already blended with its starting guess. */
  replyToPaid: number;
  enquiryToPaid: number;
  retainerTaken: number;
  /** Rupees. */
  project: number;
  retainer: number;
};

/** What a new client is worth over the year: the project, plus a retainer if they take one. */
export const clientWorth = (book: Book, wantsRetainer = false) => book.project + (wantsRetainer ? 1 : book.retainerTaken) * book.retainer * START.months;

/** A retainer on its own, for a client who has already paid for a project. */
export const retainerWorth = (book: Book) => book.retainer * START.months;

/**
 * How a step is ordered: the rupees it is expected to bring, plus what would be lost by leaving it
 * a week. A step that keeps (a retainer to offer) is ordered on its value alone; one that fades
 * (an enquiry waiting for an answer) gets up to half as much again while it is fresh.
 */
export const order = (expected: number, half?: number) => expected * (half ? 2 - fade(7, half) : 1);
