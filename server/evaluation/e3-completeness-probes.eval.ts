/** E3: completeness heuristic probes (paper Sections 5 and 6.4).
 *  Passes constructed document texts to the rule-based checks, as deployed (commit
 *  c689ee4, reproduced below) and as revised (src/modules/completenessRules.ts), for a
 *  project registered with 10 units. Writes evaluation/results/e3-probes.json. */
import { it, expect } from 'vitest';
import fs from 'fs';
import { signatureConcern, unitCountConcern } from '../src/modules/completenessRules.js';

const OUT = new URL('./results/', import.meta.url);
const UNITS = 10;

// The original heuristics, copied from src/modules/completeness.ts at commit c689ee4.
const deployedUnitFlag = (text: string) => {
  const m = text.toLowerCase().match(/(\d+)\s*(dwelling\s+)?units?/);
  return !!m && Number(m[1]) !== UNITS && Number(m[1]) > 0;
};
const deployedSignatureFlag = (text: string) => !/sign(ature|ed)/.test(text.toLowerCase());

const PROBES = [
  { check: 'units', text: 'Proposed: 10 dwelling units on 2.1 acres', should_flag: false },
  { check: 'units', text: 'HVAC: 2 units per floor; total dwelling units: 10', should_flag: false },
  { check: 'units', text: 'Phase 1 includes 6 units; phase 2 adds 4 units (10 total)', should_flag: false },
  { check: 'units', text: 'The building contains 8 dwelling units.', should_flag: true },
  { check: 'signature', text: 'Applicant signature: ____________', should_flag: true },
  { check: 'signature', text: 'Unsigned draft for review', should_flag: true },
  { check: 'signature', text: 'Owner (sign here): J. Smith', should_flag: false },
  { check: 'signature', text: 'Signature: Jane Doe', should_flag: false },
];

it('E3 completeness probes', () => {
  const rows = PROBES.map(p => {
    const deployed = p.check === 'units' ? deployedUnitFlag(p.text) : deployedSignatureFlag(p.text);
    const revised = p.check === 'units' ? unitCountConcern(p.text, UNITS) !== null : signatureConcern(p.text) !== null;
    return { ...p, deployed_flags: deployed, deployed_correct: deployed === p.should_flag, revised_flags: revised, revised_correct: revised === p.should_flag };
  });
  const summary = {
    generated_at: new Date().toISOString(), registered_units: UNITS, probes: rows,
    deployed_correct: rows.filter(r => r.deployed_correct).length, revised_correct: rows.filter(r => r.revised_correct).length, total: rows.length,
  };
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(new URL('e3-probes.json', OUT), JSON.stringify(summary, null, 2));
  console.table(rows.map(({ check, text, should_flag, deployed_flags, revised_flags }) => ({ check, text, should_flag, deployed_flags, revised_flags })));
  expect(summary.revised_correct).toBe(summary.total);
});
