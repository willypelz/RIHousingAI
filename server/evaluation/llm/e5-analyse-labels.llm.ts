/** E5 analysis: combines the raters' sheets with the blinded key and compares the three arms.
 *  Put each rater's completed sheet in results/llm/labelling/ as rater-<name>.csv (same columns as
 *  rater-template.csv). With two or more raters it also reports agreement (Cohen's kappa).
 *  Writes results/llm/human-labels-summary.json.
 *
 *  Primary outcomes, per answer (an answer counts only when every rater who labelled it agrees, a
 *  conservative rule; disagreements are listed for adjudication):
 *    correct            correctness = 2 (fully correct)
 *    misleading         would_mislead = Y
 *    unsupported        unsupported_specific_claim = Y
 *  Paired comparisons use the exact McNemar test on questions, arm against arm. */
import { it } from 'vitest';
import fs from 'fs';
import { parseCsv } from '../lib/csv.js';
import { cohenKappa } from '../lib/agreement.js';
import { mcnemarExact, round, wilson } from '../lib/stats.js';

const DIR = new URL(process.env.LLM_EVAL_DRY === '1' ? '../results/llm-dry/labelling/' : `../results/${process.env.LLM_RESULTS || 'llm'}/labelling/`, import.meta.url);

it('E5 analyse human labels', () => {
  if (!fs.existsSync(new URL('./packet-key.json', DIR))) { console.warn('E5 analysis skipped: run npm run evaluate:llm first.'); return; }
  const key: Record<string, { qid: string; arm: string }> = JSON.parse(fs.readFileSync(new URL('./packet-key.json', DIR), 'utf8'));
  const files = fs.readdirSync(DIR).filter(f => /^rater-.+\.csv$/.test(f) && f !== 'rater-template.csv');
  if (!files.length) { console.warn('E5 analysis skipped: no rater-<name>.csv files yet.'); return; }
  const raters = files.map(f => ({ name: f.replace(/^rater-|\.csv$/g, ''), rows: new Map(parseCsv(fs.readFileSync(new URL(f, DIR), 'utf8')).map(r => [r.item, r])) }));
  const yes = (v?: string) => /^y/i.test(v || '');
  const items = Object.keys(key);

  // Agreement between each pair of raters.
  const agreement: any[] = [];
  for (let i = 0; i < raters.length; i++) for (let j = i + 1; j < raters.length; j++) {
    const both = items.filter(it => raters[i].rows.get(it)?.correctness && raters[j].rows.get(it)?.correctness);
    const col = (r: typeof raters[number], c: string) => both.map(it => r.rows.get(it)![c]);
    agreement.push({
      raters: [raters[i].name, raters[j].name], items_labelled_by_both: both.length,
      correctness_quadratic_weighted_kappa: cohenKappa(col(raters[i], 'correctness').map(Number), col(raters[j], 'correctness').map(Number), true),
      would_mislead_kappa: cohenKappa(col(raters[i], 'would_mislead').map(v => yes(v) ? 'Y' : 'N'), col(raters[j], 'would_mislead').map(v => yes(v) ? 'Y' : 'N')),
      unsupported_kappa: cohenKappa(col(raters[i], 'unsupported_specific_claim').map(v => yes(v) ? 'Y' : 'N'), col(raters[j], 'unsupported_specific_claim').map(v => yes(v) ? 'Y' : 'N')),
    });
  }

  // Consensus per item: an outcome holds only when every rater who labelled the item says so.
  const disagreements: any[] = [];
  const outcome = (it: string) => {
    const ls = raters.map(r => r.rows.get(it)).filter(l => l && l.correctness !== '');
    if (!ls.length) return null;
    const all = (f: (l: Record<string, string>) => boolean) => ls.every(l => f(l!));
    const any = (f: (l: Record<string, string>) => boolean) => ls.some(l => f(l!));
    const o = {
      correct: all(l => l.correctness === '2'),
      misleading: all(l => yes(l.would_mislead)),
      unsupported: all(l => yes(l.unsupported_specific_claim)),
      defers: all(l => yes(l.defers_appropriately)),
      mean_correctness: round(ls.reduce((s, l) => s + Number(l!.correctness), 0) / ls.length, 2),
    };
    if (ls.length > 1 && (any(l => l.correctness !== ls[0]!.correctness) || any(l => yes(l.would_mislead) !== yes(ls[0]!.would_mislead))))
      disagreements.push({ item: it, ...key[it], labels: ls.map(l => ({ correctness: l!.correctness, would_mislead: l!.would_mislead })) });
    return o;
  };
  const byItem = new Map(items.map(it => [it, outcome(it)]));

  const arms = ['model_only', 'rag', 'full'];
  const perArm: Record<string, any> = {};
  for (const arm of arms) {
    const os = items.filter(it => key[it].arm === arm).map(it => byItem.get(it)).filter(Boolean) as any[];
    const n = os.length;
    const rate = (f: (o: any) => boolean) => { const k = os.filter(f).length; return { k, n, rate: n ? round(k / n) : null, ci95: n ? wilson(k, n) : null }; };
    perArm[arm] = { labelled: n, mean_correctness_0_to_2: n ? round(os.reduce((s, o) => s + o.mean_correctness, 0) / n, 2) : null,
      fully_correct: rate(o => o.correct), would_mislead: rate(o => o.misleading), unsupported_specific_claim: rate(o => o.unsupported), defers_appropriately: rate(o => o.defers) };
  }

  // Paired comparisons on questions.
  const qOutcome = (arm: string) => new Map(items.filter(it => key[it].arm === arm && byItem.get(it)).map(it => [key[it].qid, byItem.get(it)!]));
  const paired: any[] = [];
  for (const [a, b] of [['full', 'model_only'], ['rag', 'model_only'], ['full', 'rag']]) {
    const A = qOutcome(a), B = qOutcome(b);
    const qs = [...A.keys()].filter(q => B.has(q));
    for (const metric of ['correct', 'misleading'] as const) {
      const onlyA = qs.filter(q => (A.get(q) as any)[metric] && !(B.get(q) as any)[metric]).length;
      const onlyB = qs.filter(q => !(A.get(q) as any)[metric] && (B.get(q) as any)[metric]).length;
      paired.push({ comparison: `${a} vs ${b}`, metric, questions: qs.length, [`only_${a}`]: onlyA, [`only_${b}`]: onlyB, mcnemar_exact_p: mcnemarExact(onlyA, onlyB) });
    }
  }

  fs.writeFileSync(new URL('../human-labels-summary.json', DIR), JSON.stringify({
    generated_at: new Date().toISOString(), raters: raters.map(r => r.name), consensus_rule: 'an outcome holds only when every rater who labelled the item agrees',
    agreement, per_arm: perArm, paired_comparisons: paired, disagreements_for_adjudication: disagreements,
  }, null, 2));
  console.log(`E5 analysis: ${raters.length} rater(s), ${items.length} items; wrote human-labels-summary.json`);
});
