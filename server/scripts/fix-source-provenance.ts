/** One-off repair for databases seeded before the provenance fixes.
 *  Dry run by default; pass --apply to write.
 *    npx tsx scripts/fix-source-provenance.ts            # show what would change
 *    npx tsx scripts/fix-source-provenance.ts --apply    # write the changes
 *
 *  1. Statewide sources (RIGL 45-23, RI Zoning Atlas, Technical Paper 173, RIHousing) were
 *     attached to Cumberland's planning office or the State Building Code Commission. The
 *     RIGL one was therefore hidden from assistant retrieval for every other municipality.
 *     They are moved to their own state agencies.
 *  2. Generic statewide approval types named the State Building Code Commission as the
 *     authority for planning, sewer, water, building and inspections. Their agency is cleared,
 *     so the pathway shows "<Town> ... (confirm locally)" instead. Existing projects keep the
 *     old text until their pathway is regenerated.
 *  3. Seeded sources had last_verified_at stamped with the seeding date. Sources never
 *     updated through the Sources page are reset to null ("not yet verified"); record real
 *     check dates there afterwards. */
import 'dotenv/config';
import { all, col, insert, now } from '../src/db/firestore.js';

const APPLY = process.argv.includes('--apply');

const STATE_AGENCIES = [
  { key: 'legislature', name: 'Rhode Island General Assembly', department: 'General Laws', website: 'http://webserver.rilegislature.gov' },
  { key: 'planning', name: 'RI Division of Statewide Planning', department: null, website: 'https://planning.ri.gov' },
  { key: 'atlas', name: 'HousingWorks RI / National Zoning Atlas', department: null, website: null },
  { key: 'rihousing', name: 'RIHousing', department: null, website: 'https://www.rihousing.com/developers/' },
] as const;

const SOURCE_AGENCY: [string, (typeof STATE_AGENCIES)[number]['key']][] = [
  ['45-23', 'legislature'],
  ['Rhode Island Zoning Atlas', 'atlas'],
  ['Technical Paper 173', 'planning'],
  ['RIHousing Developer Funding Programs', 'rihousing'],
];

const GENERIC_NO_AGENCY = ['planning_generic', 'building_permit_generic', 'sewer_generic', 'water_generic', 'inspections_generic'];

async function run() {
  console.log(APPLY ? 'APPLYING changes' : 'DRY RUN (pass --apply to write)');
  const agencies = await all('agencies');
  const agencyId: Record<string, number> = {};
  for (const a of STATE_AGENCIES) {
    const existing = agencies.find(x => x.name === a.name && x.municipality_id == null);
    if (existing) { agencyId[a.key] = existing.id; continue; }
    console.log('create agency', a.name);
    if (APPLY) {
      const created = await insert('agencies', { municipality_id: null, level: 'state', name: a.name,
        department: a.department, phone: null, email: null, address: null, website: a.website });
      agencyId[a.key] = created.id;
    }
  }

  const sources = await all('official_sources');
  for (const [titlePart, key] of SOURCE_AGENCY) {
    const s = sources.find(x => String(x.title).includes(titlePart));
    if (!s) { console.log('not found:', titlePart); continue; }
    if (agencyId[key] && s.agency_id === agencyId[key]) continue;
    console.log(`source ${s.id} "${s.title}": agency ${s.agency_id} -> ${agencyId[key] ?? '(new ' + key + ')'}`);
    if (APPLY) await col('official_sources').doc(String(s.id)).update({ agency_id: agencyId[key] });
  }

  for (const t of await all('approval_types')) {
    if (!GENERIC_NO_AGENCY.includes(t.code) || t.agency_id == null) continue;
    console.log(`approval type ${t.code}: agency ${t.agency_id} -> null`);
    if (APPLY) await col('approval_types').doc(String(t.id)).update({ agency_id: null });
  }

  const changed = new Set((await all('source_changes')).map(c => c.source_id));
  for (const s of sources) {
    if (s.doc_version !== 'seed-curated' || changed.has(s.id) || s.last_verified_at == null) continue;
    console.log(`source ${s.id} "${s.title}": last_verified_at ${s.last_verified_at} -> null (seed date, not a verification)`);
    if (APPLY) {
      await col('official_sources').doc(String(s.id)).update({ last_verified_at: null });
      await insert('source_changes', { source_id: s.id, changed_by: null, changed_at: now(),
        change_note: 'Cleared seeding date recorded as a verification date; awaiting a real verification.' });
    }
  }
  console.log('done');
}

run().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1); });
