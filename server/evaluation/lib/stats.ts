/** Small statistics and retrieval helpers for the evaluation scripts. */

/** Wilson score interval for k successes out of n (default 95%). */
export function wilson(k: number, n: number, z = 1.96): [number, number] {
  const p = k / n, d = 1 + (z * z) / n, c = p + (z * z) / (2 * n);
  const h = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [round((c - h) / d), round((c + h) / d)];
}

/** Exact two-sided McNemar test from the two discordant counts b and c. */
export function mcnemarExact(b: number, c: number): number {
  const n = b + c, k = Math.min(b, c);
  if (n === 0) return 1;
  let tail = 0;
  for (let i = 0; i <= k; i++) tail += binom(n, i);
  return round(Math.min(1, (2 * tail) / 2 ** n), 4);
}

function binom(n: number, k: number): number {
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return r;
}

export const round = (x: number, d = 3) => Math.round(x * 10 ** d) / 10 ** d;

/** hit@1, hit@k and mean reciprocal rank over the top k. */
export function rankingMetrics(rankings: number[][], relevant: number[][], k = 5) {
  let h1 = 0, hk = 0, mrr = 0;
  rankings.forEach((ids, i) => {
    const gold = new Set(relevant[i]);
    if (ids.length && gold.has(ids[0])) h1++;
    const r = ids.slice(0, k).findIndex(id => gold.has(id));
    if (r >= 0) { hk++; mrr += 1 / (r + 1); }
  });
  const n = rankings.length;
  return { n, hit1: h1, hit5: hk, hit1_rate: round(h1 / n), hit5_rate: round(hk / n), mrr: round(mrr / n), hit1_ci95: wilson(h1, n) };
}

const STOP = new Set('the a an and or of to in for on is are be do does i my me what how which who can there this that with when need now under into by at it'.split(' '));

export function tokenize(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9]+/g) || [])
    .filter(w => !STOP.has(w))
    .map(w => (w.length > 4 && w.endsWith('s') ? w.slice(0, -1) : w));
}

/** Okapi BM25 baseline (k1 = 1.2, b = 0.75) over whole-word tokens. */
export function bm25Rank(docs: { id: number; text: string }[], query: string, k = 5, k1 = 1.2, b = 0.75): number[] {
  const toks = docs.map(d => tokenize(d.text));
  const N = docs.length, avg = toks.reduce((a, t) => a + t.length, 0) / N;
  const df = new Map<string, number>();
  toks.forEach(t => new Set(t).forEach(w => df.set(w, (df.get(w) || 0) + 1)));
  const q = tokenize(query);
  return docs.map((d, i) => {
    let s = 0;
    for (const w of q) {
      const f = toks[i].filter(x => x === w).length;
      if (!f) continue;
      const n = df.get(w)!;
      s += Math.log(1 + (N - n + 0.5) / (n + 0.5)) * (f * (k1 + 1)) / (f + k1 * (1 - b + (b * toks[i].length) / avg));
    }
    return { id: d.id, s };
  }).filter(x => x.s > 0).sort((a, b2) => b2.s - a.s || a.id - b2.id).slice(0, k).map(x => x.id);
}
