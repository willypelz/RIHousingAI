/** E5 follow-up: where do the links that fail come from? (paper Section 6.8)
 *  Reads results/llm/link-check.json (from npm run check:links) and responses.jsonl, makes no network
 *  or model calls, and writes results/llm/link-sources.json. It separates:
 *   - links that are URLs held in the knowledge base (official sources and agency websites), which the
 *     model was given and copied, from links the model supplied itself;
 *   - links that loaded but redirected to an unrelated page. Many municipal sites (CivicPlus) serve
 *     /<number>/<name> pages by number alone, so an address with a real number and an invented name
 *     loads whatever page has that number. A link counts as "redirected to an unrelated page" when it
 *     names such a page (/<number>/<name>, or /DocumentCenter/View/<number>/<name>) and the final
 *     address is not such a page or its name shares no word of four or more letters with the
 *     requested name (so /190/Planning-Department -> /190/Planning counts as the same page, while
 *     /168/Building-Zoning -> /168/Historic-District-Commission does not). This is a heuristic, not a
 *     bound: it misses unrelated redirects of other kinds and may accept a related-sounding wrong page.
 *     Every pair it flags is listed in the output for inspection.
 *  Run with: npm run analyse:link-sources */
import { it } from 'vitest';
import fs from 'fs';
import { seed } from '../../src/db/seed.js';
import { updateSourceUrls } from '../../scripts/update-source-urls.js';
import { all } from '../../src/db/firestore.js';
import { round, wilson, mcnemarExact } from '../lib/stats.js';

const DIR = new URL('../results/llm/', import.meta.url);
const ARMS = ['model_only', 'rag', 'full'] as const;
const URL_RE = /https?:\/\/[^\s)\]>"'`]+/gi;
const key = (u: string) => u.replace(/[.,;:!?]+$/, '').replace(/\/+$/, '').toLowerCase();

/** The name part of a numbered page, e.g. "/168/Building-Zoning" -> {num: "168", name: "building-zoning"}. */
function numberedPage(u: string): { num: string; name: string } | null {
  let p: string;
  try { p = new URL(u).pathname; } catch { return null; }
  const m = p.match(/^\/(?:DocumentCenter\/View\/)?(\d+)\/([^/]+)\/?$/i);
  return m ? { num: m[1], name: decodeURIComponent(m[2]).toLowerCase() } : null;
}

it('E5 link sources', async () => {
  const lcFile = new URL('link-check.json', DIR);
  if (!fs.existsSync(lcFile)) { console.warn('Skipped: run npm run check:links first.'); return; }
  const lc = JSON.parse(fs.readFileSync(lcFile, 'utf8'));
  const byKey = new Map<string, any>(lc.links.map((l: any) => [key(l.url), l]));
  const wrongPage = (l: any) => {
    if (l.verdict !== 'ok' || !l.final_url) return false;
    const a = numberedPage(l.url);
    if (!a) return false;
    const b = numberedPage(l.final_url);
    if (!b) return true;
    const words = (n: string) => new Set(n.split(/[^a-z0-9]+/).filter(w => w.length >= 4));
    const wa = words(a.name);
    return ![...words(b.name)].some(w => wa.has(w));
  };

  await seed();
  // E5's answers were generated from the knowledge base before the source-address fix of 24 Dec 2026
  // (scripts/update-source-urls.ts). Restore it, so they are checked against the addresses the model was given.
  await updateSourceUrls(true, { reverse: true, quiet: true });
  const sources = await all<any>('official_sources');
  const agencies = (await all<any>('agencies')).filter(a => a.website);
  const kb = new Set<string>([...sources.map(s => key(s.url)), ...agencies.map(a => key(a.website))]);
  const kbStatus = (u: string) => {
    const l = byKey.get(key(u));
    return l ? { checked: true, verdict: wrongPage(l) ? 'redirected_to_an_unrelated_page' : l.verdict, status: l.status, final_url: l.final_url, error: l.error }
             : { checked: false, note: 'not linked in any answer, so not checked' };
  };

  const answers = fs.readFileSync(new URL('responses.jsonl', DIR), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
    .filter(r => r.requested_model === lc.model)
    .map(r => {
      const links = [...new Set(((r.answer as string).match(URL_RE) || []).map(key))].map(k => ({ k, l: byKey.get(k), inKb: kb.has(k) }));
      const bad = (x: typeof links[number]) => x.l && (x.l.verdict === 'broken' || wrongPage(x.l));
      return {
        qid: r.qid, arm: r.arm, run: r.run,
        broken_kb: links.some(x => x.inKb && x.l?.verdict === 'broken'),
        broken_other: links.some(x => !x.inKb && x.l?.verdict === 'broken'),
        wrong_page: links.some(x => x.l && wrongPage(x.l)),
        bad_kb: links.some(x => x.inKb && bad(x)),
        bad_other: links.some(x => !x.inKb && bad(x)),
        bad_any: links.some(bad),
      };
    });

  const flags = ['broken_kb', 'broken_other', 'wrong_page', 'bad_kb', 'bad_other', 'bad_any'] as const;
  const perArm: Record<string, any> = {};
  for (const arm of ARMS) {
    const rows = answers.filter(a => a.arm === arm), n = rows.length;
    perArm[arm] = Object.fromEntries(flags.map(f => { const k = rows.filter(a => a[f]).length; return [f, { k, n, rate: round(k / n), ci95: wilson(k, n) }]; }));
  }
  const paired: Record<string, any> = {};
  for (const f of ['bad_other', 'bad_any'] as const) for (const [x, y] of [['rag', 'model_only'], ['full', 'model_only'], ['full', 'rag']]) {
    const X = new Map(answers.filter(a => a.arm === x && a.run === 1).map(a => [a.qid, a[f]]));
    const Y = new Map(answers.filter(a => a.arm === y && a.run === 1).map(a => [a.qid, a[f]]));
    const qs = [...X.keys()].filter(q => Y.has(q));
    const b = qs.filter(q => X.get(q) && !Y.get(q)).length, c = qs.filter(q => !X.get(q) && Y.get(q)).length;
    paired[`${f}:${x}_vs_${y}`] = { b, c, p_exact_mcnemar: mcnemarExact(b, c) };
  }

  fs.writeFileSync(new URL('link-sources.json', DIR), JSON.stringify({
    generated_at: new Date().toISOString(), link_check_run_at: lc.checked_at, model: lc.model,
    definitions: {
      broken: '404 or 410, or the host name does not exist or refuses connections (from link-check.json)',
      wrong_page: 'loaded, but a numbered page (/<number>/<name>) redirected to an unrelated page (see the heuristic in the script header)',
      bad: 'broken or wrong_page',
      kb: 'the URL is held in the knowledge base (an official source or an agency website)',
    },
    knowledge_base_sources: sources.map(s => ({ id: s.id, title: s.title, url: s.url, ...kbStatus(s.url) })),
    knowledge_base_agency_websites: agencies.map(a => ({ agency: a.name, url: a.website, ...kbStatus(a.website) })),
    per_arm: perArm,
    paired_run1: paired,
    redirected_to_an_unrelated_page: lc.links.filter(wrongPage).map((l: any) => ({ url: l.url, final_url: l.final_url })),
  }, null, 2));
  console.log('Wrote results/llm/link-sources.json');
});
