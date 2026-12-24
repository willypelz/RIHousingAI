/** E1: pathway invariant sweep (paper Sections 5 and 6.1-6.2).
 *  Builds the approval pathway for every combination of municipality and project facts
 *  and checks the hard guardrails. Writes evaluation/results/e1-*.json. */
import { it, expect } from 'vitest';
import fs from 'fs';
import { seed } from '../src/db/seed.js';
import { all, insert, where } from '../src/db/firestore.js';
import { buildPathway } from '../src/modules/pathways.js';
import { round } from './lib/stats.js';

// E1_OUT and E1_MUNICIPALITIES run a subset into another folder (used by npm run test:emulator).
const OUT = new URL(process.env.E1_OUT ? `./${process.env.E1_OUT.replace(/\/?$/, '/')}` : './results/', import.meta.url);
const ONLY = process.env.E1_MUNICIPALITIES ? process.env.E1_MUNICIPALITIES.split(',').map(s => s.trim()) : null;
const UNITS = [1, 2, 3, 10, 50];
const KINDS = ['new_construction', 'conversion', 'addition'];
const SEWER = ['public_sewer', 'septic', 'unknown'];
const WATER = ['public_water', 'well', 'unknown'];

it('E1 pathway sweep', async () => {
  await seed();
  const munis = (await all('municipalities')).filter((m: any) => !ONLY || ONLY.includes(m.name));
  if (ONLY && munis.length !== ONLY.length) throw new Error(`E1: unknown municipality in E1_MUNICIPALITIES=${process.env.E1_MUNICIPALITIES}`);
  const types: Record<number, any> = Object.fromEntries((await all('approval_types')).map((t: any) => [t.id, t]));
  const sources: Record<number, any> = Object.fromEntries((await all('official_sources')).map((s: any) => [s.id, s]));
  const rows: any[] = [];

  for (const m of munis) for (const units of UNITS) for (const kind of KINDS) for (const sewer of SEWER) for (const water of WATER) {
    const p = await insert('projects', { name: 'eval', address: 'eval', municipality_id: m.id, units, construction_kind: kind,
      sewer_service: sewer, water_service: water, dev_type: 'multi_family', status: 'draft' });
    await buildPathway(p);
    const pas = await where('project_approvals', 'project_id', p.id);
    const stages = await where('review_stages', 'project_id', p.id);
    const items = await where('checklist_items', 'project_id', p.id);

    // Depth-first search for a cycle in the stage-dependency graph.
    const byId = new Map(stages.map((s: any) => [s.id, s]));
    const state = new Map<number, number>();
    let cycle = false;
    const visit = (id: number) => {
      if (state.get(id) === 1) { cycle = true; return; }
      if (state.get(id) === 2) return;
      state.set(id, 1);
      for (const d of (byId.get(id) as any)?.depends_on || []) visit(d);
      state.set(id, 2);
    };
    stages.forEach((s: any) => visit(s.id));

    const live = (code: string[]) => pas.some((pa: any) => code.includes(types[pa.approval_type_id].code) && pa.applicability !== 'not_applicable');
    const count = (a: string) => pas.filter((x: any) => x.applicability === a).length;
    rows.push({
      municipality: m.name, verified_local_data: m.coverage_status !== 'planned', units, construction_kind: kind, sewer, water,
      applicable: count('applicable'), conditional: count('conditional'), not_applicable: count('not_applicable'),
      flagged_unverified: pas.filter((pa: any) => (pa.applicability_note || '').includes('not yet verified')).length,
      stages: stages.length, dependencies: stages.reduce((a: number, s: any) => a + (s.depends_on || []).length, 0),
      checklist_items: items.length, items_without_source: items.filter((i: any) => !sources[i.source_id]?.url).length,
      fee_items: items.filter((i: any) => i.item_type === 'fee').length,
      fee_items_with_amount: items.filter((i: any) => i.fee_amount != null).length,
      dependency_cycle: cycle,
      other_municipality_approval: pas.some((pa: any) => { const t = types[pa.approval_type_id]; return t.municipality_id != null && t.municipality_id !== m.id; }),
      septic_approval: live(['ridem_owts']),
      sewer_approval: live(['sewer_connection', 'sewer_generic', 'warwick_sewer_connection']),
      water_approval: live(['water_connection', 'water_generic', 'warwick_water_connection']),
    });
  }

  const sum = (k: string, r = rows) => r.reduce((a, x) => a + (typeof x[k] === 'boolean' ? Number(x[k]) : x[k]), 0);
  const mean = (k: string, r: any[]) => round(sum(k, r) / r.length, 2);
  const local = rows.filter(r => r.verified_local_data), other = rows.filter(r => !r.verified_local_data);
  const group = (r: any[]) => ({
    scenarios: r.length,
    ...Object.fromEntries(['applicable', 'conditional', 'not_applicable', 'flagged_unverified', 'checklist_items', 'stages'].map(k => [`mean_${k}`, mean(k, r)])),
    share_with_no_applicable_approval: round(r.filter(x => x.applicable === 0).length / r.length),
  });
  const summary = {
    generated_at: new Date().toISOString(),
    scenarios: rows.length,
    knowledge_base: { municipalities: munis.length, approval_types: Object.keys(types).length, official_sources: Object.keys(sources).length,
      sources_with_verification_date: Object.values(sources).filter((s: any) => s.last_verified_at).length },
    totals: { approval_evaluations: sum('applicable') + sum('conditional') + sum('not_applicable'), checklist_items: sum('checklist_items'),
      stages: sum('stages'), fee_items: sum('fee_items') },
    invariant_violations: {
      checklist_items_without_source: sum('items_without_source'),
      fee_items_with_amount: sum('fee_items_with_amount'),
      dependency_cycles: sum('dependency_cycle'),
      other_municipality_approvals: sum('other_municipality_approval'),
      septic_approval_on_public_sewer: rows.filter(r => r.sewer === 'public_sewer' && r.septic_approval).length,
      sewer_approval_on_septic: rows.filter(r => r.sewer === 'septic' && r.sewer_approval).length,
      unknown_sewer_without_both_conditional: rows.filter(r => r.sewer === 'unknown' && !(r.septic_approval && r.sewer_approval)).length,
    },
    coverage: { verified_local_data: group(local), other_municipalities: group(other) },
    private_well_scenarios_with_any_water_approval: rows.filter(r => r.water === 'well' && r.water_approval).length,
  };

  fs.mkdirSync(OUT, { recursive: true });
  const cols = Object.keys(rows[0]);
  const csv = [cols.join(','), ...rows.map(r => cols.map(c => String(r[c])).join(','))].join('\n') + '\n';
  fs.writeFileSync(new URL('e1-scenarios.csv', OUT), csv);
  fs.writeFileSync(new URL('e1-summary.json', OUT), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary, null, 2));

  // The hard guardrails must hold in every scenario.
  expect(summary.invariant_violations.checklist_items_without_source).toBe(0);
  expect(summary.invariant_violations.fee_items_with_amount).toBe(0);
  expect(summary.invariant_violations.dependency_cycles).toBe(0);
  expect(summary.invariant_violations.other_municipality_approvals).toBe(0);
});
