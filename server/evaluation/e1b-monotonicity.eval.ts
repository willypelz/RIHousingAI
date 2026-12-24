/** E1b: information monotonicity of the applicability engine (paper Section 4).
 *  Learning an unknown fact (sewer or water service) may resolve a "conditional" result, but must never
 *  turn "applicable" into "not applicable" or the reverse. The script checks this in two ways:
 *  1. Rule well-formedness: every fact a rule requires is declared conditional-on-unknown (the
 *     sufficient condition proved in Section 4).
 *  2. Exhaustively: for every municipality, unit count and construction kind, each scenario with an
 *     unknown fact is compared with every scenario that fills that fact in.
 *  Writes results/e1b-monotonicity.json and fails on any violation. */
import { it, expect } from 'vitest';
import fs from 'fs';
import { seed } from '../src/db/seed.js';
import { all, insert, where } from '../src/db/firestore.js';
import { buildPathway } from '../src/modules/pathways.js';

const OUT = new URL('./results/', import.meta.url);
const UNITS = [1, 2, 3, 10, 50];
const KINDS = ['new_construction', 'conversion', 'addition'];
const SEWER = ['public_sewer', 'septic', 'unknown'];
const WATER = ['public_water', 'well', 'unknown'];

it('E1b information monotonicity', async () => {
  await seed();
  const types = await all('approval_types');
  const malformed = types.filter((t: any) => Object.keys(t.applicability_rules?.requires || {}).some(f => t.applicability_rules.conditional_on_unknown !== f))
    .map((t: any) => t.code);

  const munis = await all('municipalities');
  const result = new Map<string, Map<number, string>>(); // scenario -> approval type -> applicability
  for (const m of munis) for (const u of UNITS) for (const k of KINDS) for (const s of SEWER) for (const w of WATER) {
    const p = await insert('projects', { name: 'mono', address: 'mono', municipality_id: m.id, units: u, construction_kind: k, sewer_service: s, water_service: w, dev_type: 'multi_family', status: 'draft' });
    await buildPathway(p);
    result.set([m.id, u, k, s, w].join('|'), new Map((await where('project_approvals', 'project_id', p.id)).map((pa: any) => [pa.approval_type_id, pa.applicability])));
  }

  const refinements = (v: string, dom: string[]) => (v === 'unknown' ? dom.filter(x => x !== 'unknown') : [v]);
  let pairs = 0;
  const violations: any[] = [];
  for (const m of munis) for (const u of UNITS) for (const k of KINDS) for (const s of SEWER) for (const w of WATER) {
    if (s !== 'unknown' && w !== 'unknown') continue;
    const before = result.get([m.id, u, k, s, w].join('|'))!;
    for (const s2 of refinements(s, SEWER)) for (const w2 of refinements(w, WATER)) {
      const after = result.get([m.id, u, k, s2, w2].join('|'))!;
      pairs++;
      for (const [typeId, a] of before) {
        const b = after.get(typeId) ?? 'not_applicable';
        if (a !== 'conditional' && a !== b) violations.push({ municipality: m.name, units: u, kind: k, from: { sewer: s, water: w, result: a }, to: { sewer: s2, water: w2, result: b }, approval_type_id: typeId });
      }
    }
  }
  const out = { generated_at: new Date().toISOString(), rules_requiring_an_undeclared_fact: malformed, refinement_pairs_checked: pairs, violations: violations.length, examples: violations.slice(0, 10) };
  fs.writeFileSync(new URL('./e1b-monotonicity.json', OUT), JSON.stringify(out, null, 2));
  expect(malformed).toEqual([]);
  expect(violations.length).toBe(0);
});
