/** Source check: does every official link the platform shows still lead where it says?
 *  Checks, once each: the knowledge base's official sources, agency and municipality websites, the 39
 *  zoning-ordinance links, the map tools, the land-use reform source, the funding program pages and the
 *  links on the client's FAQ page. Each result is ok, broken or unknown (see lib/linkCheck.ts); an ok page
 *  is also flagged when a numbered municipal page lands on an unrelated page, or when the page title says
 *  it was not found. Needs internet access, so run it on your own computer:
 *    npm run check:sources
 *  Writes results/sources/source-check.json, with the date it ran; websites change, so a later run can differ. */
import { it } from 'vitest';
import fs from 'fs';
import { seed } from '../../src/db/seed.js';
import { all } from '../../src/db/firestore.js';
import { ORDINANCE_LINKS, MAP_TOOLS, REFORMS_SOURCE, STATE_REFORMS } from '../../src/modules/zoningData.js';
import { FUNDING_PROGRAMS } from '../../src/modules/fundingData.js';
import { checkLink, redirectedToUnrelatedPage } from '../lib/linkCheck.js';

const OUT = new URL('../results/sources/', import.meta.url);
const TIMEOUT_MS = Number(process.env.LINK_TIMEOUT_MS || 20000);
const CONCURRENCY = Number(process.env.LINK_CONCURRENCY || 4);
const NOT_FOUND_TITLE = /page not found|not found|404|error/i;

it('Source check', async () => {
  await seed();
  const links: { category: string; label: string; url: string }[] = [];
  const add = (category: string, label: string, url: string | null | undefined) => { if (url && /^https?:\/\//.test(url)) links.push({ category, label, url }); };
  for (const s of await all<any>('official_sources')) add('knowledge_base_source', s.title, s.url);
  for (const a of await all<any>('agencies')) add('agency_website', a.name, a.website);
  for (const m of await all<any>('municipalities')) add('municipality_website', m.name, m.website);
  for (const [town, l] of Object.entries(ORDINANCE_LINKS)) add('zoning_ordinance', town, (l as any).url);
  for (const t of MAP_TOOLS) add('map_tool', t.name, t.url);
  add('reform_source', REFORMS_SOURCE.title, REFORMS_SOURCE.url);
  for (const r of STATE_REFORMS as any[]) for (const [k, v] of Object.entries(r)) if (typeof v === 'string' && /^https?:\/\//.test(v)) add('state_reform', `${r.title ?? r.name ?? r.code ?? 'reform'} (${k})`, v);
  for (const p of FUNDING_PROGRAMS) add('funding_program', p.name, p.url);
  const faq = fs.readFileSync(new URL('../../../client/src/views/FaqView.vue', import.meta.url), 'utf8');
  for (const u of new Set(faq.match(/https?:\/\/[^'"\s`)]+/g) || [])) add('faq_page_link', 'FAQ page', u);

  const distinct = [...new Set(links.map(l => l.url))];
  console.log(`Source check: ${links.length} links (${distinct.length} distinct).`);
  const results = new Map<string, any>();
  const todo = [...distinct];
  const worker = async () => { while (todo.length) { const u = todo.shift()!; results.set(u, await checkLink(u, TIMEOUT_MS, true)); } };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  const rows = links.map(l => {
    const r = results.get(l.url);
    const unrelated = redirectedToUnrelatedPage(r);
    const notFoundTitle = r.verdict === 'ok' && !!r.title && NOT_FOUND_TITLE.test(r.title);
    return { ...l, verdict: r.verdict, status: r.status, final_url: r.final_url, title: r.title ?? null, error: r.error,
      redirected_to_an_unrelated_page: unrelated, title_says_not_found: notFoundTitle,
      works: r.verdict === 'ok' && !unrelated && !notFoundTitle };
  });
  const categories = [...new Set(rows.map(r => r.category))];
  const summary = Object.fromEntries(categories.map(c => {
    const rs = rows.filter(r => r.category === c);
    return [c, { links: rs.length, works: rs.filter(r => r.works).length, broken: rs.filter(r => r.verdict === 'broken').length,
      unknown: rs.filter(r => r.verdict === 'unknown').length, redirected_to_an_unrelated_page: rs.filter(r => r.redirected_to_an_unrelated_page).length,
      title_says_not_found: rs.filter(r => r.title_says_not_found).length }];
  }));
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(new URL('source-check.json', OUT), JSON.stringify({
    checked_at: new Date().toISOString(), timeout_ms: TIMEOUT_MS,
    note: 'works = loads, does not land on an unrelated numbered page, and its title does not say not found. unknown (blocked, server error, timeout) is not counted as broken. Titles matching /not found|404|error/ are flagged for reading, not judged automatically.',
    summary, needs_attention: rows.filter(r => !r.works), links: rows,
  }, null, 2));
  console.log('Source check summary:', JSON.stringify(summary));
});
