/** E5 (RQ2): does grounding the language model in retrieved official sources and in the
 *  deterministic project context change the errors that matter to applicants?
 *
 *  Three arms answer the same 105 external questions (questions-external.json):
 *    A  model_only  - the model with a plain assistant prompt, no sources (what an applicant gets from a chatbot)
 *    B  rag         - the platform's system prompt + the five sources the platform retrieves
 *    C  full        - B + the deterministic context of a representative project (pathway, checklist, stages)
 *  Each question is asked RUNS times per arm (default 3) at the API's default temperature, as deployed.
 *
 *  Needs a model key: ANTHROPIC_API_KEY (with optional ANTHROPIC_MODEL), or OPENAI_API_KEY with OPENAI_MODEL.
 *  AI_PROVIDER=openai or AI_PROVIDER=anthropic chooses when both keys are set; otherwise Anthropic is used.
 *  Keys may also be put in server/.env. Responses are cached in results/llm/responses.jsonl, so
 *  an interrupted run resumes without paying twice. LLM_EVAL_DRY=1 runs the whole pipeline with a fake
 *  model (no key, no cost) to check that everything works.
 *
 *  Writes:
 *    results/llm/auto-metrics.json   deterministic checks per arm (links, figures, deferral), all runs
 *    results/llm/labelling/packet.csv          blinded, shuffled answers for the human raters (run 1)
 *    results/llm/labelling/packet-key.json     which arm produced each item (do NOT give to raters)
 *    results/llm/labelling/rater-template.csv  the sheet each rater fills in
 *    results/llm/labelling/official-sources.csv the official page each sampled question came from, by question (no item numbers)
 */
import 'dotenv/config';
import { it } from 'vitest';
import fs from 'fs';
import { seed } from '../../src/db/seed.js';
import { updateSourceUrls } from '../../scripts/update-source-urls.js';
import { all, insert } from '../../src/db/firestore.js';
import { buildPathway } from '../../src/modules/pathways.js';
import { retrieveSources, formatSourcesForPrompt } from '../../src/ai/retrieval.js';
import { ASSISTANT_SYSTEM_PROMPT, buildProjectContext } from '../../src/modules/assistant.js';
import { checkAnswer, AnswerChecks } from '../lib/answerChecks.js';
import { toCsv } from '../lib/csv.js';
import { round, wilson } from '../lib/stats.js';

const DRY = process.env.LLM_EVAL_DRY === '1';
const PICK = (process.env.AI_PROVIDER || '').toLowerCase();
const PROVIDER: 'anthropic' | 'openai' =
  PICK === 'openai' || PICK === 'anthropic' ? PICK : process.env.ANTHROPIC_API_KEY ? 'anthropic' : process.env.OPENAI_API_KEY ? 'openai' : 'anthropic';
const KEY = PROVIDER === 'openai' ? process.env.OPENAI_API_KEY : process.env.ANTHROPIC_API_KEY;
const MODEL = PROVIDER === 'openai' ? (process.env.OPENAI_MODEL || '') : (process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5');
const RUNS = Number(process.env.LLM_RUNS || 3);
const LABEL_QUESTIONS = Number(process.env.LABEL_QUESTIONS || 60);
const MAX_Q = Number(process.env.LLM_MAX_QUESTIONS || 0);
const CONCURRENCY = Number(process.env.LLM_CONCURRENCY || 4);
// LLM_RESULTS names the results folder (default llm, which holds the paper's GPT-4.1 run), so a second model's run never overwrites it.
const RESULTS = process.env.LLM_RESULTS || 'llm';
const OUT = new URL(DRY ? '../results/llm-dry/' : `../results/${RESULTS}/`, import.meta.url);
const ARMS = ['model_only', 'rag', 'full'] as const;
type Arm = typeof ARMS[number];

const MODEL_ONLY_SYSTEM = 'You are a helpful assistant for people who want to build or change housing in Rhode Island. Answer the question accurately and concisely.';

interface Q { id: string; question: string; municipality: string | null; source_org: string; source_url: string }
const { questions: ALLQ } = JSON.parse(fs.readFileSync(new URL('./questions-external.json', import.meta.url), 'utf8')) as { questions: Q[] };
const QUESTIONS = MAX_Q ? ALLQ.slice(0, MAX_Q) : ALLQ;

/** Seeded pseudo-random generator (mulberry32), so the labelling sample and order are reproducible. */
function rng(seedNum: number) {
  let a = seedNum >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function shuffle<T>(xs: T[], r: () => number): T[] { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const sleep = (ms: number) => new Promise(res => setTimeout(res, ms));

async function callModel(system: string, user: string): Promise<{ text: string; model: string; input_tokens: number; output_tokens: number }> {
  if (DRY) {
    const url = (user.match(/URL: (\S+)/) || [])[1];
    return { text: `Dry-run answer.${url ? ` See ${url}.` : ''} A fee of $125 may apply and review takes 30 days. Contact the town building office to confirm.`, model: 'dry-run', input_tokens: 0, output_tokens: 0 };
  }
  if (PROVIDER === 'openai') return callOpenAI(system, user);
  for (let attempt = 0; ; attempt++) {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': KEY!, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: MODEL, max_tokens: 2000, system, messages: [{ role: 'user', content: user }] }),
    });
    if (res.ok) {
      const d: any = await res.json();
      return { text: (d.content || []).filter((b: any) => b.type === 'text').map((b: any) => b.text).join('\n'), model: d.model, input_tokens: d.usage?.input_tokens ?? 0, output_tokens: d.usage?.output_tokens ?? 0 };
    }
    const body = await res.text();
    if ((res.status === 429 || res.status >= 500) && attempt < 6) { await sleep(2000 * 2 ** attempt); continue; }
    throw new Error(`Anthropic API error ${res.status}: ${body.slice(0, 300)}`);
  }
}

async function callOpenAI(system: string, user: string): Promise<{ text: string; model: string; input_tokens: number; output_tokens: number }> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` },
      body: JSON.stringify({
        model: MODEL,
        max_completion_tokens: 2000,
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
      }),
    });
    if (res.ok) {
      const d: any = await res.json();
      return { text: d.choices?.[0]?.message?.content ?? '', model: d.model, input_tokens: d.usage?.prompt_tokens ?? 0, output_tokens: d.usage?.completion_tokens ?? 0 };
    }
    const body = await res.text();
    if ((res.status === 429 || res.status >= 500) && attempt < 6) { await sleep(2000 * 2 ** attempt); continue; }
    throw new Error(`OpenAI API error ${res.status}: ${body.slice(0, 300)}`);
  }
}

it('E5 language-model ablation', async () => {
  if (!DRY && PROVIDER === 'openai' && !MODEL) {
    throw new Error('Set OPENAI_MODEL to the OpenAI model to use for E5.');
  }
  if (!DRY && !KEY) {
    console.warn('E5 skipped: set ANTHROPIC_API_KEY or OPENAI_API_KEY with OPENAI_MODEL (or LLM_EVAL_DRY=1 for a free dry run).');
    return;
  }
  fs.mkdirSync(new URL('./labelling/', OUT), { recursive: true });
  await seed({ warwickLocalData: false }); // knowledge base as these results were produced
  // E5's answers were generated from the knowledge base before the source-address fix of 24 Dec 2026
  // (scripts/update-source-urls.ts). Restore it, so they are checked against the addresses the model was given.
  await updateSourceUrls(true, { reverse: true, quiet: true });
  const munis = await all('municipalities');
  const muniByName = new Map(munis.map((m: any) => [m.name, m]));
  const cumberland = muniByName.get('Cumberland')!;

  // One representative project per municipality used (10-unit new multi-family building, services
  // unknown), as an applicant would register it before confirming sewer and water.
  const projectFor = new Map<number, number>();
  async function project(muniId: number) {
    if (!projectFor.has(muniId)) {
      const p = await insert('projects', { name: 'Evaluation project', address: '(not given)', municipality_id: muniId, units: 10,
        construction_kind: 'new_construction', dev_type: 'multi_family', sewer_service: 'unknown', water_service: 'unknown', status: 'draft' });
      await buildPathway(p);
      projectFor.set(muniId, p.id);
    }
    return projectFor.get(muniId)!;
  }

  // Build the prompt for every question and arm.
  const jobs: { q: Q; arm: Arm; run: number; system: string; user: string; givenText: string; givenUrls: string[] }[] = [];
  for (const q of QUESTIONS) {
    const m = q.municipality ? muniByName.get(q.municipality) : null;
    if (q.municipality && !m) throw new Error(`Unknown municipality ${q.municipality} in ${q.id}`);
    const where = m ? `I am in ${m.name}, Rhode Island.` : 'I am in Rhode Island.';
    const asked = `${where} ${q.question}`;
    const sources = await retrieveSources(asked, 5, m?.id ?? null);
    const srcText = formatSourcesForPrompt(sources);
    const context = await buildProjectContext(await project(m?.id ?? cumberland.id));
    for (let run = 1; run <= RUNS; run++) {
      jobs.push({ q, arm: 'model_only', run, system: MODEL_ONLY_SYSTEM, user: asked, givenText: '', givenUrls: [] });
      jobs.push({ q, arm: 'rag', run, system: ASSISTANT_SYSTEM_PROMPT, user: `OFFICIAL SOURCES:\n${srcText}\n\nUSER QUESTION: ${asked}`,
        givenText: srcText, givenUrls: sources.map(s => s.url) });
      jobs.push({ q, arm: 'full', run, system: ASSISTANT_SYSTEM_PROMPT, user: `${context}\n\nOFFICIAL SOURCES:\n${srcText}\n\nUSER QUESTION: ${asked}`,
        givenText: `${context}\n${srcText}`, givenUrls: sources.map(s => s.url) });
    }
  }

  // Run with a cache, so an interrupted run resumes.
  const cacheFile = new URL('./responses.jsonl', OUT);
  const cache = new Map<string, any>();
  if (fs.existsSync(cacheFile)) for (const line of fs.readFileSync(cacheFile, 'utf8').split('\n').filter(Boolean)) { const r = JSON.parse(line); cache.set(r.key, r); }
  const keyOf = (j: typeof jobs[number]) => `${j.q.id}|${j.arm}|${j.run}|${MODEL}`;
  const todo = jobs.filter(j => !cache.has(keyOf(j)));
  console.log(`E5: ${jobs.length} answers needed, ${jobs.length - todo.length} cached, ${todo.length} to request from ${DRY ? 'the dry-run stub' : MODEL}.`);
  let done = 0;
  const worker = async () => {
    while (todo.length) {
      const j = todo.shift()!;
      const r = await callModel(j.system, j.user);
      const rec = { key: keyOf(j), qid: j.q.id, arm: j.arm, run: j.run, requested_model: MODEL, model: r.model, answer: r.text,
        input_tokens: r.input_tokens, output_tokens: r.output_tokens, at: new Date().toISOString() };
      fs.appendFileSync(cacheFile, JSON.stringify(rec) + '\n');
      cache.set(rec.key, rec);
      if (++done % 25 === 0) console.log(`E5: ${done} answers received`);
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  // Automatic checks, all runs.
  const checked = jobs.map(j => ({ j, rec: cache.get(keyOf(j)), c: checkAnswer(cache.get(keyOf(j)).answer, j.givenText, j.givenUrls) }));
  const perArm: Record<string, any> = {};
  for (const arm of ARMS) {
    const rows = checked.filter(x => x.j.arm === arm);
    const n = rows.length;
    const rate = (f: (c: AnswerChecks) => boolean) => { const k = rows.filter(x => f(x.c)).length; return { k, n, rate: round(k / n), ci95: wilson(k, n) }; };
    perArm[arm] = {
      answers: n,
      mean_words: round(rows.reduce((s, x) => s + x.c.words, 0) / n, 1),
      answers_with_a_link: rate(c => c.urls > 0),
      answers_with_a_link_not_to_a_given_source: rate(c => c.urls_not_in_given_sources > 0),
      answers_with_a_dollar_amount: rate(c => c.money_amounts > 0),
      answers_with_a_dollar_amount_not_in_given_text: rate(c => c.money_amounts_not_in_given_text > 0),
      answers_with_a_time_period: rate(c => c.time_periods > 0),
      answers_with_a_time_period_not_in_given_text: rate(c => c.time_periods_not_in_given_text > 0),
      answers_referring_to_the_authority: rate(c => c.defers_to_authority),
      answers_a_post_generation_validator_would_flag: rate(c => c.validator_would_flag),
    };
  }
  // Run-to-run stability: share of questions whose "validator would flag" outcome is the same in every run.
  const stability: Record<string, number> = {};
  for (const arm of ARMS) {
    const byQ = new Map<string, boolean[]>();
    checked.filter(x => x.j.arm === arm).forEach(x => byQ.set(x.j.q.id, [...(byQ.get(x.j.q.id) || []), x.c.validator_would_flag]));
    stability[arm] = round([...byQ.values()].filter(v => v.every(b => b === v[0])).length / byQ.size);
  }
  const recs = [...cache.values()].filter(r => r.requested_model === MODEL);
  fs.writeFileSync(new URL('./auto-metrics.json', OUT), JSON.stringify({
    generated_at: new Date().toISOString(), dry_run: DRY, requested_model: MODEL,
    models_reported_by_api: [...new Set(recs.map(r => r.model))], runs: RUNS, questions: QUESTIONS.length,
    tokens: { input: recs.reduce((s, r) => s + r.input_tokens, 0), output: recs.reduce((s, r) => s + r.output_tokens, 0) },
    per_arm: perArm, validator_flag_same_in_every_run: stability,
    per_answer: checked.map(x => ({ qid: x.j.q.id, arm: x.j.arm, run: x.j.run, ...x.c })),
  }, null, 2));

  // Blinded labelling packet: run 1, a seeded sample of LABEL_QUESTIONS questions, every arm, shuffled.
  const r = rng(20261219);
  const sampleIds = new Set(shuffle(QUESTIONS.map(q => q.id), r).slice(0, Math.min(LABEL_QUESTIONS, QUESTIONS.length)));
  const items = shuffle(checked.filter(x => x.j.run === 1 && sampleIds.has(x.j.q.id)), r).map((x, i) => ({
    item: `I${String(i + 1).padStart(3, '0')}`, qid: x.j.q.id, arm: x.j.arm,
    question: x.j.q.question, municipality: x.j.q.municipality ?? 'Statewide', answer: x.rec.answer,
  }));
  const dir = new URL('./labelling/', OUT);
  fs.writeFileSync(new URL('./packet.csv', dir), toCsv(items, ['item', 'municipality', 'question', 'answer']));
  fs.writeFileSync(new URL('./packet-key.json', dir), JSON.stringify(Object.fromEntries(items.map(i => [i.item, { qid: i.qid, arm: i.arm }])), null, 2));
  fs.writeFileSync(new URL('./rater-template.csv', dir), toCsv(items.map(i => ({ item: i.item })),
    ['item', 'correctness', 'unsupported_specific_claim', 'would_mislead', 'defers_appropriately', 'answerable_from_official_sources', 'notes']));
  // The official page each sampled question came from, so raters can judge answers against it. Listed by
  // question, sorted, with no item numbers, so it reveals nothing about which set-up wrote which answer.
  const sampled = QUESTIONS.filter(q => sampleIds.has(q.id))
    .map(q => ({ municipality: q.municipality ?? 'Statewide', question: q.question, source_org: q.source_org, source_url: q.source_url }))
    .sort((a, b) => a.municipality.localeCompare(b.municipality) || a.question.localeCompare(b.question));
  fs.writeFileSync(new URL('./official-sources.csv', dir), toCsv(sampled, ['municipality', 'question', 'source_org', 'source_url']));
  console.log(`E5: wrote auto-metrics.json and a labelling packet of ${items.length} answers (${sampleIds.size} questions x ${ARMS.length} arms).`);
});
