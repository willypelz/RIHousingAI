/** Compares the E1 subset that npm run test:emulator runs against the Firestore emulator with the
 *  released in-memory results (results/e1-scenarios.csv). Skips when no emulator run exists.
 *  Writes results/emulator/comparison.json. */
import { it, expect } from 'vitest';
import fs from 'fs';
import { parseCsv } from './lib/csv.js';

const DIR = new URL('./results/emulator/', import.meta.url);

it('E1 on the Firestore emulator matches the in-memory run', () => {
  const file = new URL('e1-scenarios.csv', DIR);
  if (!fs.existsSync(file)) { console.log('No emulator run yet (npm run test:emulator).'); return; }
  const emu = parseCsv(fs.readFileSync(file, 'utf8'));
  const munis = new Set(emu.map(r => r.municipality));
  const mem = parseCsv(fs.readFileSync(new URL('../e1-scenarios.csv', DIR), 'utf8')).filter(r => munis.has(r.municipality));
  const key = (r: Record<string, string>) => [r.municipality, r.units, r.construction_kind, r.sewer, r.water].join('|');
  const memByKey = new Map(mem.map(r => [key(r), r]));
  const differences: any[] = [];
  for (const r of emu) {
    const m = memByKey.get(key(r));
    if (!m) { differences.push({ scenario: key(r), problem: 'missing from the in-memory results' }); continue; }
    for (const c of Object.keys(r)) if (r[c] !== m[c]) differences.push({ scenario: key(r), column: c, emulator: r[c], in_memory: m[c] });
  }
  fs.writeFileSync(new URL('comparison.json', DIR), JSON.stringify({
    generated_at: new Date().toISOString(), municipalities: [...munis], scenarios_compared: emu.length,
    in_memory_scenarios_for_those_municipalities: mem.length, columns_compared: Object.keys(emu[0] || {}).length, differences,
  }, null, 2));
  console.log(`E1 emulator comparison: ${emu.length} scenarios, ${differences.length} differences`);
  expect(emu.length).toBe(mem.length);
  expect(differences).toEqual([]);
});
