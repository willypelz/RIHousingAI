/** Inter-rater agreement: Cohen's kappa (unweighted or quadratic-weighted) for two raters. */
import { round } from './stats.js';

export function cohenKappa(a: (string | number)[], b: (string | number)[], weighted = false): number | null {
  const pairs = a.map((x, i) => [x, b[i]] as const).filter(([x, y]) => x !== '' && y !== '' && x != null && y != null);
  const n = pairs.length;
  if (n === 0) return null;
  const cats = [...new Set(pairs.flatMap(([x, y]) => [String(x), String(y)]))].sort();
  const k = cats.length;
  if (k === 1) return 1;
  const idx = new Map(cats.map((c, i) => [c, i]));
  const obs = Array.from({ length: k }, () => Array(k).fill(0));
  pairs.forEach(([x, y]) => obs[idx.get(String(x))!][idx.get(String(y))!]++);
  const ra = obs.map(r => r.reduce((s, v) => s + v, 0)), cb = cats.map((_, j) => obs.reduce((s, r) => s + r[j], 0));
  // Weight = disagreement cost. Quadratic weights need numeric, ordered categories.
  const num = cats.map(Number);
  const w = (i: number, j: number) => weighted && num.every(v => !Number.isNaN(v))
    ? ((num[i] - num[j]) ** 2) / ((Math.max(...num) - Math.min(...num)) ** 2)
    : (i === j ? 0 : 1);
  let po = 0, pe = 0;
  for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) {
    po += w(i, j) * obs[i][j] / n;
    pe += w(i, j) * ra[i] * cb[j] / (n * n);
  }
  return pe === 0 ? 1 : round(1 - po / pe);
}
