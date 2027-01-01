/**
 * The ranking model itself: logistic regression over the words of a job post, small enough to train
 * inside an engine run and store as JSON. No database or server code in here; see ranker.ts.
 */
export type Post = { source: string; role: string | null; location: string | null; description: string; hasEmail: boolean };
/** y is 1 for a post worth going after, 0 for one that isn't; weight says how much it counts. */
export type Example = Post & { y: 0 | 1; weight: number };
export type Model = { bias: number; words: Record<string, number> };

const MAX_WORDS = 2500;
const EPOCHS = 12;
const STOP = new Set(
  "a an and are as at be been but by can do for from has have if in into is it its more not of on or our so that the their them they this to up us was we were what when which who will with you your".split(" "),
);

/** The distinct words, word pairs and facts of a post. */
export function features(post: Post): string[] {
  const words = (text: string) => (text.toLowerCase().match(/[a-z][a-z0-9+#.]*[a-z0-9+#]|[a-z]/g) ?? []).filter((w) => !STOP.has(w) && w.length < 25);
  const out = new Set<string>([`source:${post.source}`]);
  if (post.hasEmail) out.add("has:email");
  for (const [prefix, list] of [
    ["role:", words(post.role ?? "")],
    ["place:", words(post.location ?? "").slice(0, 20)],
    ["", words(post.description).slice(0, 400)],
  ] as const) {
    list.forEach((word, i) => {
      out.add(prefix + word);
      if (i && prefix !== "place:") out.add(`${prefix}${list[i - 1]} ${word}`);
    });
  }
  return [...out];
}

export function train(examples: Example[]): Model {
  const docs = examples.map((e) => features(e));
  const seen = new Map<string, number>();
  for (const doc of docs) for (const f of doc) seen.set(f, (seen.get(f) ?? 0) + 1);
  const vocab = [...seen]
    .filter(([, n]) => n >= 3 && n < docs.length * 0.95)
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .slice(0, MAX_WORDS)
    .map(([f]) => f);
  const index = new Map(vocab.map((f, i) => [f, i]));
  const rows = docs.map((doc) => doc.map((f) => index.get(f)).filter((i) => i !== undefined));

  const w = new Float64Array(vocab.length);
  const g = new Float64Array(vocab.length).fill(1e-6);
  let bias = 0;
  let gBias = 1e-6;
  const order = rows.map((_, i) => i);
  let seed = 7; // Fixed, so the same data always gives the same model.
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (let epoch = 0; epoch < EPOCHS; epoch++) {
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    for (const r of order) {
      const row = rows[r];
      const x = 1 / Math.sqrt(row.length || 1);
      let z = bias;
      for (const i of row) z += w[i] * x;
      const error = (sigmoid(z) - examples[r].y) * examples[r].weight;
      gBias += error * error;
      bias -= (0.1 * error) / Math.sqrt(gBias);
      for (const i of row) {
        const grad = error * x + 0.002 * w[i];
        g[i] += grad * grad;
        w[i] -= (0.1 * grad) / Math.sqrt(g[i]);
      }
    }
  }
  return { bias: round(bias), words: Object.fromEntries(vocab.map((f, i) => [f, round(w[i])])) };
}

/** 0 to 1: higher means go after it sooner. A ranking, not a real chance of being hired. */
export function predict(model: Model, post: Post) {
  const known = features(post).filter((f) => Object.hasOwn(model.words, f));
  const x = 1 / Math.sqrt(known.length || 1);
  return sigmoid(known.reduce((z, f) => z + model.words[f] * x, model.bias));
}

/**
 * The words that moved a post's rank most, up or down. Giving an email address is never named as a
 * reason to go later: its weight can turn negative only because the companies that get emailed are
 * the ones with an address, and most of those stay silent, which says nothing against the address.
 */
export function reasons(model: Model, post: Post, direction: 1 | -1, limit = 4) {
  return features(post)
    .filter((f) => Object.hasOwn(model.words, f) && model.words[f] * direction > 0.05 && !(direction === -1 && f === "has:email"))
    .sort((a, b) => (model.words[b] - model.words[a]) * direction)
    .slice(0, limit)
    .map((f) => (f === "has:email" ? "gives an email address" : f.replace(/^source:/, "from ").replace(/^(role|place):/, "")));
}

/**
 * How well the model sorts posts it wasn't trained on: the chance that it puts a good one above a
 * bad one (0.5 is a coin flip, 1 is perfect), from three-fold cross-validation. Null when there are
 * too few of either kind to say.
 */
export function accuracy(examples: Example[]): number | null {
  const good = examples.filter((e) => e.y === 1);
  const bad = examples.filter((e) => e.y === 0);
  if (good.length < 12 || bad.length < 12) return null;
  const folds = [0, 1, 2].map((k) => [...good.filter((_, i) => i % 3 === k), ...bad.filter((_, i) => i % 3 === k)]);
  let total = 0;
  for (const [k, test] of folds.entries()) {
    const model = train(folds.filter((_, i) => i !== k).flat());
    const scored = test.map((e) => ({ y: e.y, p: predict(model, e) }));
    let wins = 0;
    let pairs = 0;
    for (const a of scored) {
      if (a.y !== 1) continue;
      for (const b of scored) {
        if (b.y !== 0) continue;
        pairs++;
        wins += a.p > b.p ? 1 : a.p === b.p ? 0.5 : 0;
      }
    }
    total += wins / pairs;
  }
  return total / 3;
}

const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));
const round = (n: number) => Math.round(n * 1e4) / 1e4;
