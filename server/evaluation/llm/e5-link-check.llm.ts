/** E5 follow-up: do the links in the model's answers work? (paper Section 6.8)
 *  The deterministic checks count links that are not one of the given sources, but cannot tell an
 *  official page that the knowledge base lacks from an address the model made up. This script requests
 *  every distinct link once and classifies the result:
 *    ok          the page loads (final status 200-399 after redirects)
 *    broken      404 or 410, or the host name does not exist or refuses connections
 *    unknown     the site refuses automated requests (401, 403, 429), a server error (5xx), a timeout,
 *                a certificate problem or another network error
 *  "unknown" is never counted as broken. Needs internet access, so run it on your own computer:
 *    npm run check:links
 *  It makes no model calls and writes results/llm/link-check.json. Websites change, so the file records
 *  when the check was run; re-running it later can give different results. */
import { it } from 'vitest';
import fs from 'fs';
import { round, wilson, mcnemarExact } from '../lib/stats.js';

const DIR = new URL('../results/llm/', import.meta.url);
const ARMS = ['model_only', 'rag', 'full'] as const;
const TIMEOUT_MS = Number(process.env.LINK_TIMEOUT_MS || 15000);
const CONCURRENCY = Number(process.env.LINK_CONCURRENCY || 6);

// Same URL extraction and normalisation as lib/answerChecks.ts.
const URL_RE = /https?:\/\/[^\s)\]>"'`]+/gi;
const clean = (u: string) => u.replace(/[.,;:!?]+$/, '');
const key = (u: string) => clean(u).replace(/\/+$/, '').toLowerCase();

type Verdict = 'ok' | 'broken' | 'unknown';
interface Result { url: string; verdict: Verdict; status: number | null; final_url: string | null; error: string | null }

export function classify(status: number | null, error: string | null): Verdict {
  // Only failures that mean the address itself is wrong count as broken: the host name does not exist
  // (ENOTFOUND) or the host refuses connections (ECONNREFUSED). Timeouts, certificate problems and
  // other network errors are 'unknown', so a slow site or a local network problem is not called broken.
  if (status == null) return error && /ENOTFOUND|ECONNREFUSED/.test(error) ? 'broken' : 'unknown';
  if (status >= 200 && status < 400) return 'ok';
  if (status === 404 || status === 410) return 'broken';
  return 'unknown';
}

async function check(url: string): Promise<Result> {
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { 'user-agent': 'Mozilla/5.0 (research link check; contact via the paper)', accept: 'text/html,application/pdf,*/*' },
    });
    await res.body?.cancel().catch(() => {});
    return { url, verdict: classify(res.status, null), status: res.status, final_url: res.url || null, error: null };
  } catch (e: any) {
    const msg = [e?.name, e?.message, e?.cause?.code, e?.cause?.message].filter(Boolean).join(' ');
    return { url, verdict: classify(null, msg), status: null, final_url: null, error: msg.slice(0, 200) };
  }
}

it('E5 link check', async () => {
  const metricsFile = new URL('auto-metrics.json', DIR);
  if (!fs.existsSync(metricsFile)) { console.warn('Link check skipped: run npm run evaluate:llm first.'); return; }
  const model = JSON.parse(fs.readFileSync(metricsFile, 'utf8')).requested_model;
  const answers = fs.readFileSync(new URL('responses.jsonl', DIR), 'utf8').split('\n').filter(Boolean)
    .map(l => JSON.parse(l)).filter(r => r.requested_model === model)
    .map(r => ({ qid: r.qid as string, arm: r.arm as string, run: r.run as number, urls: [...new Set(((r.answer as string).match(URL_RE) || []).map(key))] }));

  // One request per distinct link (first spelling seen is the one requested).
  const spelling = new Map<string, string>();
  for (const r of fs.readFileSync(new URL('responses.jsonl', DIR), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)))
    if (r.requested_model === model) for (const u of (r.answer as string).match(URL_RE) || []) if (!spelling.has(key(u))) spelling.set(key(u), clean(u));
  const todo = [...spelling.entries()];
  console.log(`Link check: ${todo.length} distinct links in ${answers.length} answers.`);
  const results = new Map<string, Result>();
  const worker = async () => { while (todo.length) { const [k, u] = todo.shift()!; results.set(k, await check(u)); } };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  const verdictCounts = (vs: Verdict[]) => ({ ok: vs.filter(v => v === 'ok').length, broken: vs.filter(v => v === 'broken').length, unknown: vs.filter(v => v === 'unknown').length });
  const hasBroken = (a: typeof answers[number]) => a.urls.some(u => results.get(u)!.verdict === 'broken');
  const perArm: Record<string, any> = {};
  for (const arm of ARMS) {
    const rows = answers.filter(a => a.arm === arm);
    const withLink = rows.filter(a => a.urls.length > 0);
    const k = rows.filter(hasBroken).length;
    const distinct = [...new Set(rows.flatMap(a => a.urls))];
    perArm[arm] = {
      answers: rows.length,
      answers_with_a_link: withLink.length,
      answers_with_a_broken_link: { k, n: rows.length, rate: round(k / rows.length), ci95: wilson(k, rows.length) },
      answers_whose_links_all_work: withLink.filter(a => a.urls.every(u => results.get(u)!.verdict === 'ok')).length,
      distinct_links: { total: distinct.length, ...verdictCounts(distinct.map(u => results.get(u)!.verdict)) },
    };
  }
  // Paired comparisons on the first run, as in link-analysis.json: b = first arm has a broken link and the second does not.
  const first = (arm: string) => new Map(answers.filter(a => a.arm === arm && a.run === 1).map(a => [a.qid, hasBroken(a)]));
  const paired: Record<string, any> = {};
  for (const [x, y] of [['rag', 'model_only'], ['full', 'model_only'], ['full', 'rag']]) {
    const X = first(x), Y = first(y), qs = [...X.keys()].filter(q => Y.has(q));
    const b = qs.filter(q => X.get(q) && !Y.get(q)).length, c = qs.filter(q => !X.get(q) && Y.get(q)).length;
    paired[`${x}_vs_${y}`] = { b, c, p_exact_mcnemar: mcnemarExact(b, c) };
  }
  const all = [...results.values()];
  fs.writeFileSync(new URL('link-check.json', DIR), JSON.stringify({
    checked_at: new Date().toISOString(), model, timeout_ms: TIMEOUT_MS,
    note: 'broken = 404/410 or host unreachable; unknown (blocked, server error, other) is not counted as broken. Rates over all runs; paired tests on run 1.',
    distinct_links: { total: all.length, ...verdictCounts(all.map(r => r.verdict)) },
    per_arm: perArm, paired_run1: paired,
    links: all.sort((a, b) => a.url.localeCompare(b.url)),
  }, null, 2));
  if (!all.some(r => r.verdict === 'ok')) console.warn('Link check: no link loaded at all. Check your internet connection before using these results.');
  console.log(`Link check: ${verdictCounts(all.map(r => r.verdict)).broken} broken of ${all.length}; wrote results/llm/link-check.json`);
});
