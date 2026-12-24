/** E5 (RQ2) follow-up analysis of the deterministic checks, reported in paper Section 6.8.
 *  Reads results/llm/responses.jsonl and auto-metrics.json (no model calls) and writes
 *  results/llm/link-analysis.json with:
 *   - paired comparisons between arms on the first run of each question (exact McNemar test),
 *   - the same rates without the 25 paraphrased questions, and with and without the septic-program questions,
 *   - how many answers link to a page that appears nowhere in the knowledge base,
 *   - how many link to a municipal domain other than the one the municipality's own FAQ uses.
 *  Run with: npm run analyse:links
 */
import { it } from 'vitest';
import fs from 'fs';
import { seed } from '../../src/db/seed.js';
import { updateSourceUrls } from '../../scripts/update-source-urls.js';
import { all } from '../../src/db/firestore.js';
import { round, wilson, mcnemarExact } from '../lib/stats.js';

const DIR = new URL(`../results/${process.env.LLM_RESULTS || 'llm'}/`, import.meta.url);
const ARMS = ['model_only', 'rag', 'full'] as const;
type Arm = typeof ARMS[number];

const URL_RE = /https?:\/\/[^\s)\]>"'`]+/gi;
const normUrl = (u: string) => u.replace(/[.,;:!?]+$/, '').replace(/\/+$/, '').toLowerCase();
const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, '').toLowerCase(); } catch { return ''; } };

interface Q { id: string; municipality: string | null; source_url: string; wording: string }
interface Checks { qid: string; arm: Arm; run: number; urls_not_in_given_sources: number; money_amounts_not_in_given_text: number;
  time_periods_not_in_given_text: number; defers_to_authority: boolean; validator_would_flag: boolean }

it('E5 link and subset analysis', async () => {
  const metricsFile = new URL('auto-metrics.json', DIR);
  if (!fs.existsSync(metricsFile)) { console.warn('E5 analysis skipped: run npm run evaluate:llm first.'); return; }
  const metrics = JSON.parse(fs.readFileSync(metricsFile, 'utf8'));
  const perAnswer: Checks[] = metrics.per_answer;
  const responses = new Map<string, string>();
  for (const line of fs.readFileSync(new URL('responses.jsonl', DIR), 'utf8').split('\n').filter(Boolean)) {
    const r = JSON.parse(line);
    if (r.requested_model === metrics.requested_model) responses.set(`${r.qid}|${r.arm}|${r.run}`, r.answer);
  }
  const { questions } = JSON.parse(fs.readFileSync(new URL('../../evaluation/llm/questions-external.json', import.meta.url), 'utf8')) as { questions: Q[] };
  const qById = new Map(questions.map(q => [q.id, q]));

  // Every URL the knowledge base holds: official sources and agency websites.
  await seed({ warwickLocalData: false }); // knowledge base as these results were produced
  // E5's answers were generated from the knowledge base before the source-address fix of 24 Dec 2026
  // (scripts/update-source-urls.ts). Restore it, so they are checked against the addresses the model was given.
  await updateSourceUrls(true, { reverse: true, quiet: true });
  const kb = new Set<string>([
    ...(await all<{ url: string }>('official_sources')).map(s => normUrl(s.url)),
    ...(await all<{ website: string | null }>('agencies')).filter(a => a.website).map(a => normUrl(a.website!)),
  ]);
  // The domain each municipality's own FAQ uses.
  const officialHosts = new Map<string, Set<string>>();
  for (const q of questions) if (q.municipality) {
    if (!officialHosts.has(q.municipality)) officialHosts.set(q.municipality, new Set());
    officialHosts.get(q.municipality)!.add(host(q.source_url));
  }

  const A = new Map(perAnswer.map(a => [`${a.qid}|${a.arm}|${a.run}`, a]));
  const runs = [...new Set(perAnswer.map(a => a.run))].sort();
  const allQ = [...new Set(perAnswer.map(a => a.qid))].sort();
  const isSeptic = (id: string) => /dem\.ri\.gov\/septic/.test(qById.get(id)?.source_url ?? '');
  const subsets: Record<string, string[]> = {
    all_questions: allQ,
    verbatim_only: allQ.filter(id => qById.get(id)?.wording === 'verbatim'),
    septic_program_questions: allQ.filter(isSeptic),
    without_septic_program_questions: allQ.filter(id => !isSeptic(id)),
  };

  const linksOf = (a: Checks) => [...new Set((responses.get(`${a.qid}|${a.arm}|${a.run}`)?.match(URL_RE) || []).map(normUrl))];
  const outsideKb = (a: Checks) => linksOf(a).some(u => !kb.has(u));
  const otherTownDomain = (a: Checks) => {
    const muni = qById.get(a.qid)?.municipality;
    if (!muni) return false;
    const stem = muni.toLowerCase().replace(/[^a-z]/g, '');
    const official = officialHosts.get(muni)!;
    return linksOf(a).map(host).some(h => h && h.replace(/-/g, '').includes(stem) && !official.has(h));
  };
  const measures: Record<string, (a: Checks) => boolean> = {
    unsupported_dollar_amount: a => a.money_amounts_not_in_given_text > 0,
    unsupported_time_period: a => a.time_periods_not_in_given_text > 0,
    unsupported_figure: a => a.money_amounts_not_in_given_text > 0 || a.time_periods_not_in_given_text > 0,
    link_not_to_a_given_source: a => a.urls_not_in_given_sources > 0,
    link_outside_the_knowledge_base: outsideKb,
    link_to_other_municipal_domain: otherTownDomain,
    refers_to_authority: a => a.defers_to_authority,
    validator_would_flag: a => a.validator_would_flag,
  };

  const out: any = { generated_at: new Date().toISOString(), model: metrics.requested_model, knowledge_base_urls: kb.size,
    note: 'Rates over all runs. Paired tests on run 1: b = questions where the first arm has the property and the second does not; c = the reverse.', subsets: {} };
  for (const [name, qs] of Object.entries(subsets)) {
    const res: any = { questions: qs.length };
    for (const [mName, f] of Object.entries(measures)) {
      const rates: any = {};
      for (const arm of ARMS) {
        const k = qs.reduce((acc, id) => acc + runs.filter(r => f(A.get(`${id}|${arm}|${r}`)!)).length, 0);
        const n = qs.length * runs.length;
        rates[arm] = { k, n, rate: round(k / n), ci95: wilson(k, n) };
      }
      const paired: any = {};
      for (const [x, y] of [['rag', 'model_only'], ['full', 'model_only'], ['full', 'rag']] as [Arm, Arm][]) {
        const fx = (id: string) => f(A.get(`${id}|${x}|1`)!), fy = (id: string) => f(A.get(`${id}|${y}|1`)!);
        const b = qs.filter(id => fx(id) && !fy(id)).length, c = qs.filter(id => !fx(id) && fy(id)).length;
        paired[`${x}_vs_${y}`] = { b, c, p_exact_mcnemar: round(mcnemarExact(b, c), 4) };
      }
      res[mName] = { rates, paired_run1: paired };
    }
    out.subsets[name] = res;
  }
  fs.writeFileSync(new URL('link-analysis.json', DIR), JSON.stringify(out, null, 2));
  console.log('E5: wrote results/llm/link-analysis.json');
});
