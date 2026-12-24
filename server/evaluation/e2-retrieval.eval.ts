/** E2: assistant source retrieval (paper Sections 5 and 6.3).
 *  Runs the platform's own retrieveSources() on 30 labelled questions with no
 *  municipality, a Cumberland project and a Warwick project (without verified local data in this
 *  knowledge base), and compares it with a
 *  BM25 baseline. Writes evaluation/results/e2-retrieval.json. */
import { it, expect } from 'vitest';
import fs from 'fs';
import { seed } from '../src/db/seed.js';
import { all } from '../src/db/firestore.js';
import { retrieveSources } from '../src/ai/retrieval.js';
import { bm25Rank, mcnemarExact, rankingMetrics, round } from './lib/stats.js';

const OUT = new URL('./results/', import.meta.url);
const { questions } = JSON.parse(fs.readFileSync(new URL('./questions.json', import.meta.url), 'utf8')) as
  { questions: { id: string; question: string; relevant_source_ids: number[] }[] };

it('E2 retrieval', async () => {
  // The 30 questions were labelled against the 13-source knowledge base, before Warwick's six local
  // sources were added; E2 runs on that knowledge base so the labels stay complete.
  await seed({ warwickLocalData: false });
  const munis = await all('municipalities');
  const sources = await all('official_sources');
  const statute = sources.find((s: any) => String(s.title).includes('45-23'))!;
  const scopes: [string, number | null][] = [
    ['no_municipality', null],
    ['cumberland', munis.find((m: any) => m.name === 'Cumberland')!.id],
    ['warwick', munis.find((m: any) => m.name === 'Warwick')!.id],
  ];
  const gold = questions.map(q => q.relevant_source_ids);
  const results: any = { generated_at: new Date().toISOString(), questions: questions.length, methods: {} };

  const rankingsByScope: Record<string, number[][]> = {};
  for (const [name, mid] of scopes) {
    const rankings: number[][] = [];
    for (const q of questions) rankings.push((await retrieveSources(q.question, 5, mid)).map(s => s.id));
    rankingsByScope[name] = rankings;
    results.methods[`platform_${name}`] = {
      ...rankingMetrics(rankings, gold),
      statute_rigl_45_23_retrieved_for: rankings.filter(r => r.includes(statute.id)).length,
      rankings: Object.fromEntries(questions.map((q, i) => [q.id, rankings[i]])),
    };
  }

  const docs = sources.map((s: any) => ({ id: s.id, text: `${s.title} ${s.summary ?? ''} ${s.content ?? ''}` }));
  const bm25 = questions.map(q => bm25Rank(docs, q.question));
  results.methods.bm25_no_municipality = {
    ...rankingMetrics(bm25, gold),
    rankings: Object.fromEntries(questions.map((q, i) => [q.id, bm25[i]])),
  };

  // Paired comparison at hit@1: platform (no municipality) versus BM25.
  const plat = rankingsByScope.no_municipality;
  const right = (r: number[], i: number) => r.length > 0 && gold[i].includes(r[0]);
  const bmOnly = questions.filter((_, i) => right(bm25[i], i) && !right(plat[i], i)).length;
  const platOnly = questions.filter((_, i) => right(plat[i], i) && !right(bm25[i], i)).length;
  results.paired_hit1_platform_vs_bm25 = { bm25_right_platform_wrong: bmOnly, platform_right_bm25_wrong: platOnly, mcnemar_exact_p: mcnemarExact(bmOnly, platOnly) };

  // How discriminative the platform scorer is: sources matching at least one query term.
  const matches = questions.map(q => {
    const terms = q.question.toLowerCase().split(/\W+/).filter(t => t.length > 3);
    return docs.filter(d => terms.some(t => d.text.toLowerCase().includes(t))).length;
  });
  results.platform_mean_sources_matching_a_query_term = round(matches.reduce((a, b) => a + b, 0) / matches.length, 1);

  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(new URL('e2-retrieval.json', OUT), JSON.stringify(results, null, 2));
  const brief = Object.fromEntries(Object.entries(results.methods).map(([k, v]: any) => [k, { hit1: v.hit1, hit5: v.hit5, mrr: v.mrr, hit1_ci95: v.hit1_ci95, statute: v.statute_rigl_45_23_retrieved_for }]));
  console.log(JSON.stringify({ ...brief, paired: results.paired_hit1_platform_vs_bm25 }, null, 2));

  // Regression guard: the statewide statute must be retrievable outside Cumberland.
  expect(results.methods.platform_warwick.statute_rigl_45_23_retrieved_for).toBeGreaterThan(0);
});
