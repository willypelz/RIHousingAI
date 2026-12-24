/** E6 (RQ1): does the applicability engine name the approvals that real projects need?
 *
 *  Independent experts (planners or land-use attorneys) label, for each case in
 *  expert-study/cases.json and each of the nine approval kinds the engine knows, whether the project
 *  needs it: R (required), C (required only if a condition holds), N (not required) or
 *  U (cannot tell from the description). They also list any other approval the project needs.
 *  Experts see only the case descriptions, never the engine's output.
 *
 *  Run with: npm run evaluate (it is part of the deterministic evaluation; no credentials needed).
 *  - Always writes results/e6/engine-outputs.json (keep it from the experts) and the experts' packet in
 *    results/e6/packet/ (cases.md, expert-template.csv, other-approvals-template.csv).
 *  - When completed sheets exist (results/e6/packet/expert-<initials>.csv, and optionally
 *    other-<initials>.csv and expert-adjudicated.csv), it also writes results/e6/summary.json.
 *
 *  Consensus: a label stands when all experts give it; disagreements are listed and left out unless
 *  settled in expert-adjudicated.csv (same columns). Items labelled U are left out of accuracy figures. */
import { it } from 'vitest';
import fs from 'fs';
import { seed } from '../../src/db/seed.js';
import { all, insert, where } from '../../src/db/firestore.js';
import { buildPathway } from '../../src/modules/pathways.js';
import { parseCsv, toCsv } from '../lib/csv.js';
import { cohenKappa } from '../lib/agreement.js';
import { round, wilson } from '../lib/stats.js';

const OUT = new URL('../results/e6/', import.meta.url);
const PACKET = new URL('./packet/', OUT);
const { cases, approval_slots } = JSON.parse(fs.readFileSync(new URL('./cases.json', import.meta.url), 'utf8')) as {
  cases: { id: string; municipality: string; description: string; origin: string; engine_facts: any }[];
  approval_slots: { slot: string; label: string }[];
};

const SLOT_OF: Record<string, string> = {
  planning_major_land_dev: 'planning', planning_generic: 'planning', building_permit: 'building', building_permit_generic: 'building',
  fire_plan_review: 'fire', fire_generic: 'fire', sewer_connection: 'sewer', sewer_generic: 'sewer', ridem_owts: 'septic',
  water_connection: 'water', water_generic: 'water', ridem_stormwater: 'stormwater', e911_addressing: 'e911',
  inspections_co: 'inspections', inspections_generic: 'inspections',
  warwick_planning_minor: 'planning', warwick_planning_major: 'planning', warwick_building_permit: 'building',
  warwick_fire_plan_review: 'fire', warwick_sewer_connection: 'sewer', warwick_water_connection: 'water', warwick_inspections_co: 'inspections',
};
const ENGINE_TO_LABEL: Record<string, string> = { applicable: 'R', conditional: 'C', not_applicable: 'N' };

it('E6 expert study', async () => {
  fs.mkdirSync(PACKET, { recursive: true });
  await seed(); // current knowledge base, including Warwick's local procedures, so experts review the engine as it is
  const munis = new Map((await all('municipalities')).map((m: any) => [m.name, m]));
  const types = new Map((await all('approval_types')).map((t: any) => [t.id, t]));

  // Engine output per case and slot. A slot the engine does not generate counts as not applicable.
  const engine: Record<string, Record<string, { applicability: string; note: string | null; approval: string | null }>> = {};
  for (const c of cases) {
    const m = munis.get(c.municipality);
    if (!m) throw new Error(`Unknown municipality ${c.municipality} in ${c.id}`);
    const p = await insert('projects', { name: c.id, address: '(case)', municipality_id: m.id, dev_type: 'multi_family', status: 'draft', ...c.engine_facts });
    await buildPathway(p);
    engine[c.id] = Object.fromEntries(approval_slots.map(s => [s.slot, { applicability: 'not_applicable', note: 'not generated', approval: null as string | null }]));
    for (const pa of await where('project_approvals', 'project_id', p.id)) {
      const t: any = types.get(pa.approval_type_id);
      const slot = SLOT_OF[t.code];
      // Two types can share a slot (Warwick's minor and major planning review): keep the one that applies.
      const prev = slot ? engine[c.id][slot] : null;
      if (slot && !(prev?.approval && prev.applicability !== 'not_applicable' && pa.applicability === 'not_applicable'))
        engine[c.id][slot] = { applicability: pa.applicability, note: pa.applicability_note ?? null, approval: t.name };
    }
  }
  fs.writeFileSync(new URL('./engine-outputs.json', OUT), JSON.stringify({ generated_at: new Date().toISOString(), engine }, null, 2));

  // Experts' packet (descriptions only).
  const md = [`# Cases for expert review\n`, `For each case, fill in one row per approval in expert-template.csv (R, C, N or U) and list any other approvals in other-approvals-template.csv. See EXPERT-GUIDE.md.\n`,
    ...cases.map(c => `## ${c.id} (${c.municipality})\n\n${c.description}\n`)].join('\n');
  fs.writeFileSync(new URL('./cases.md', PACKET), md);
  fs.writeFileSync(new URL('./expert-template.csv', PACKET), toCsv(cases.flatMap(c => approval_slots.map(s => ({ case_id: c.id, slot: s.slot, approval: s.label }))),
    ['case_id', 'slot', 'approval', 'label', 'condition_or_note']));
  fs.writeFileSync(new URL('./other-approvals-template.csv', PACKET), toCsv(cases.map(c => ({ case_id: c.id })), ['case_id', 'other_approvals_needed', 'notes']));

  // Analysis, once experts' sheets exist.
  const files = fs.readdirSync(PACKET).filter(f => /^expert-(?!template|adjudicated).+\.csv$/.test(f));
  if (!files.length) { console.log('E6: engine outputs and expert packet written; no expert sheets yet.'); return; }
  const experts = files.map(f => ({ name: f.replace(/^expert-|\.csv$/g, ''), rows: new Map(parseCsv(fs.readFileSync(new URL(f, PACKET), 'utf8')).map(r => [`${r.case_id}|${r.slot}`, (r.label || '').toUpperCase().trim()])) }));
  const adjFile = new URL('./expert-adjudicated.csv', PACKET);
  const adjudicated = fs.existsSync(adjFile) ? new Map(parseCsv(fs.readFileSync(adjFile, 'utf8')).map(r => [`${r.case_id}|${r.slot}`, (r.label || '').toUpperCase().trim()])) : new Map();
  const keys = cases.flatMap(c => approval_slots.map(s => `${c.id}|${s.slot}`));

  const agreement: any[] = [];
  for (let i = 0; i < experts.length; i++) for (let j = i + 1; j < experts.length; j++) {
    const both = keys.filter(k => experts[i].rows.get(k) && experts[j].rows.get(k));
    agreement.push({ experts: [experts[i].name, experts[j].name], items: both.length,
      kappa: cohenKappa(both.map(k => experts[i].rows.get(k)!), both.map(k => experts[j].rows.get(k)!)),
      raw_agreement: round(both.filter(k => experts[i].rows.get(k) === experts[j].rows.get(k)).length / (both.length || 1)) });
  }

  const disagreements: any[] = [];
  const consensus = new Map<string, string>();
  for (const k of keys) {
    if (adjudicated.get(k)) { consensus.set(k, adjudicated.get(k)!); continue; }
    const ls = experts.map(e => e.rows.get(k)).filter(Boolean) as string[];
    if (!ls.length) continue;
    if (ls.every(l => l === ls[0])) consensus.set(k, ls[0]);
    else disagreements.push({ item: k, labels: Object.fromEntries(experts.map(e => [e.name, e.rows.get(k) ?? ''])) });
  }

  const score = (subset: string[]) => {
    // Items the experts could not determine (U) are excluded from every outcome; their number is reported.
    const undeterminable = subset.filter(k => consensus.get(k) === 'U').length;
    const items = subset.filter(k => consensus.has(k) && consensus.get(k) !== 'U');
    const pair = (k: string) => [consensus.get(k)!, ENGINE_TO_LABEL[engine[k.split('|')[0]][k.split('|')[1]].applicability]] as const;
    const count = (f: (e: string, g: string) => boolean) => items.filter(k => { const [e, g] = pair(k); return f(e, g); }).length;
    const n = items.length;
    const rate = (k: number, d = n) => ({ k, n: d, rate: d ? round(k / d) : null, ci95: d ? wilson(k, d) : null });
    const requiredN = items.filter(k => pair(k)[0] === 'R').length, notRequiredN = items.filter(k => pair(k)[0] === 'N').length;
    const confusion: Record<string, Record<string, number>> = {};
    for (const e of ['R', 'C', 'N']) confusion[`experts_${e}`] = Object.fromEntries(['R', 'C', 'N'].map(g => [`engine_${g}`, count((x, y) => x === e && y === g)]));
    return {
      items_with_consensus: n,
      undeterminable_items_excluded: undeterminable,
      // Primary outcomes, always reported together (paper Section 5, E6): an engine that answered
      // 'conditional' everywhere would score perfectly on the first and badly on the second.
      primary_outcomes: ['missed_requirement_of_required', 'hedged_conditional_where_experts_were_definite'],
      exact_agreement: rate(count((e, g) => e === g)),
      missed_requirement_of_required: rate(count((e, g) => e === 'R' && g === 'N'), requiredN),
      wrongly_marked_applicable_of_not_required: rate(count((e, g) => e === 'N' && g === 'R'), notRequiredN),
      hedged_conditional_where_experts_were_definite: rate(count((e, g) => e !== 'C' && g === 'C'), requiredN + notRequiredN),
      engine_vs_consensus_kappa: cohenKappa(items.map(k => pair(k)[0]), items.map(k => pair(k)[1])),
      confusion,
    };
  };
  const all_ = keys, real = keys.filter(k => k.startsWith('C')), constructed = keys.filter(k => k.startsWith('S'));

  // Other approvals the experts named (coverage gaps), as written.
  const others: Record<string, string[]> = {};
  for (const f of fs.readdirSync(PACKET).filter(f => /^other-(?!approvals-template).+\.csv$/.test(f)))
    for (const r of parseCsv(fs.readFileSync(new URL(f, PACKET), 'utf8')))
      if (r.other_approvals_needed) (others[r.case_id] ||= []).push(`${f.replace(/^other-|\.csv$/g, '')}: ${r.other_approvals_needed}`);

  fs.writeFileSync(new URL('./summary.json', OUT), JSON.stringify({
    generated_at: new Date().toISOString(), experts: experts.map(e => e.name), adjudicated_items: adjudicated.size,
    expert_agreement: agreement, all_cases: score(all_), real_cumberland_cases: score(real), constructed_cases_other_municipalities: score(constructed),
    disagreements_for_adjudication: disagreements, other_approvals_named_by_experts: others,
  }, null, 2));
  console.log(`E6: ${experts.length} expert sheet(s) analysed; wrote results/e6/summary.json`);
});
