/** One-off repair: replace source and agency addresses that stopped working.
 *  Dry run by default; pass --apply to write.
 *    npx tsx scripts/update-source-urls.ts            # show what would change
 *    npx tsx scripts/update-source-urls.ts --apply    # write the changes
 *
 *  A link check on 23 December 2026 (evaluation/results/llm/link-sources.json) found that seven
 *  knowledge-base addresses no longer worked: the State Building Code Commission and State Fire
 *  Marshal domains did not resolve, two RIDEM permitting pages returned 404, and Cumberland's
 *  cumberlandri.org pages redirected to unrelated pages after the town moved to cumberlandri.gov.
 *  The replacements below were checked on 24 December 2026 (commit message and paper Section 6.8).
 *  Two agency phone numbers are corrected at the same time, from the agencies' own pages.
 *  Rows are matched on their old values, so running the script twice changes nothing the second time.
 *  Verification dates are not touched: a working address is not a check of the source's content.
 *
 *  With { reverse: true } it undoes the change. The E5 evaluation scripts use that to restore the
 *  knowledge base its answers were generated from (before this fix), so the released answers are
 *  still checked against the source addresses the model was actually given. */
import 'dotenv/config';
import { pathToFileURL } from 'url';
import { all, col } from '../src/db/firestore.js';

/** Old address -> new address, for official_sources.url, agencies.website and municipalities.website. */
const URLS: Record<string, string> = {
  'https://www.cumberlandri.org': 'https://www.cumberlandri.gov',
  'http://webserver.rilegislature.gov': 'https://www.rilegislature.gov', // General Assembly website: the bare host returns 404 (source check, 24 Dec 2026)
  'https://www.cumberlandri.org/180/Planning-Community-Development': 'https://www.cumberlandri.gov/196/Planning-Community-Development',
  'https://www.cumberlandri.org/168/Building-Zoning': 'https://www.cumberlandri.gov/186/Building-Zoning',
  'https://www.cumberlandri.org/221/Water-Department': 'https://www.cumberlandri.gov/246/Water',
  'https://www.cumberlandfire.org': 'https://cumberlandfire.org/',
  'https://sbcc.ri.gov': 'https://ribcc.ri.gov/',
  'https://firemarshal.ri.gov': 'https://fire-marshal.ri.gov/',
  'https://www.ri911.ri.gov': 'https://ri911.ri.gov/',
  'https://dem.ri.gov/environmental-protection-bureau/water-resources/permitting/onsite-wastewater-treatment':
    'https://dem.ri.gov/environmental-protection-bureau/water-resources/permitting/septic-onsite-wastewater-treatment-owts',
  'https://dem.ri.gov/environmental-protection-bureau/water-resources/permitting/stormwater':
    'https://dem.ri.gov/environmental-protection-bureau/water-resources/permitting/stormwater-permitting/construction',
};

/** Sources whose new address is a more specific page than their agency's site, keyed by the old source URL. */
const SOURCE_URLS: Record<string, string> = {
  ...URLS,
  'https://www.cumberlandri.org/205/Public-Works': 'https://www.cumberlandri.gov/236/Sewers', // the sewer source
  'https://sbcc.ri.gov': 'https://ribcc.ri.gov/e-permitting-regulations-and-forms-resources/laws-rules-and-regulations',
  'https://firemarshal.ri.gov': 'https://fire-marshal.ri.gov/units/plan-review-unit',
  'https://www.ri911.ri.gov': 'https://ri911.ri.gov/mapping',
};

const AGENCY_URLS: Record<string, string> = {
  ...URLS,
  'https://www.cumberlandri.org/205/Public-Works': 'https://www.cumberlandri.gov/235/Public-Works', // the DPW agency
};

/** Other agency fields to correct, keyed by the agency's new website, applied only where the old value is still present. */
const AGENCY_FIELDS: Record<string, { field: string; from: string | null; to: string }[]> = {
  'https://ribcc.ri.gov/': [
    { field: 'phone', from: '(401) 889-5550', to: '(401) 921-1590' },
    { field: 'department', from: null, to: 'State Building Office, Department of Business Regulation' },
  ],
  'https://fire-marshal.ri.gov/': [
    { field: 'phone', from: '(401) 889-5551', to: '(401) 889-5555' },
    { field: 'department', from: 'Division of Fire Safety', to: 'Office of the State Fire Marshal, Department of Business Regulation' },
  ],
  'https://cumberlandfire.org/': [
    { field: 'phone', from: null, to: '(401) 658-0544' },
    { field: 'address', from: 'Cumberland, RI', to: '3502 Mendon Road, Cumberland, RI' },
  ],
  'https://www.cumberlandri.gov/246/Water': [
    { field: 'address', from: 'Cumberland, RI', to: '98 Nate Whipple Highway, Cumberland, RI' },
  ],
};

const invert = (m: Record<string, string>) => Object.fromEntries(Object.entries(m).map(([from, to]) => [to, from]));

export async function updateSourceUrls(APPLY: boolean, opts: { reverse?: boolean; quiet?: boolean } = {}): Promise<number> {
  const REVERSE = !!opts.reverse;
  const log = opts.quiet ? () => {} : console.log;
  const sourceUrls = REVERSE ? invert(SOURCE_URLS) : SOURCE_URLS;
  const agencyUrls = REVERSE ? invert(AGENCY_URLS) : AGENCY_URLS;
  const townUrls = REVERSE ? invert(URLS) : URLS;
  log((APPLY ? 'APPLYING changes' : 'DRY RUN (pass --apply to write)') + (REVERSE ? ', in reverse' : ''));
  let changes = 0;
  const change = async (collection: string, id: number, data: Record<string, unknown>, what: string) => {
    changes++;
    log(`${collection} ${id}: ${what}`);
    if (APPLY) await col(collection).doc(String(id)).update(data);
  };

  for (const s of await all<any>('official_sources')) {
    const to = sourceUrls[s.url];
    if (to) await change('official_sources', s.id, { url: to }, `"${s.title}" ${s.url} -> ${to}`);
  }
  for (const a of await all<any>('agencies')) {
    const to = agencyUrls[a.website];
    // AGENCY_FIELDS is keyed by the new website: forwards that is where the agency is going, in reverse where it is.
    const site = REVERSE ? a.website : (to ?? a.website);
    const data: Record<string, unknown> = {};
    const notes: string[] = [];
    if (to) { data.website = to; notes.push(`website ${a.website} -> ${to}`); }
    for (const f of AGENCY_FIELDS[site] ?? []) {
      const [from, toValue] = REVERSE ? [f.to, f.from] : [f.from, f.to];
      if ((a[f.field] ?? null) === from) { data[f.field] = toValue; notes.push(`${f.field} ${JSON.stringify(a[f.field] ?? null)} -> ${JSON.stringify(toValue)}`); }
    }
    if (notes.length) await change('agencies', a.id, data, `${a.name}: ${notes.join('; ')}`);
  }
  for (const m of await all<any>('municipalities')) {
    const to = townUrls[m.website];
    if (to) await change('municipalities', m.id, { website: to }, `${m.name} website ${m.website} -> ${to}`);
  }
  log(changes ? `${changes} row(s) ${APPLY ? 'updated' : 'would change'}.` : 'Nothing to change.');
  return changes;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  updateSourceUrls(process.argv.includes('--apply')).then(() => process.exit(0), e => { console.error(e); process.exit(1); });
}
