/** Add Warwick's verified local procedures to a store that was seeded before they existed.
 *  Dry run by default; pass --apply to write.
 *    npx tsx scripts/add-warwick-local-data.ts            # show what would be added
 *    npx tsx scripts/add-warwick-local-data.ts --apply    # add it
 *  Adds 5 agencies, 6 official sources and 7 approval types bound to Warwick and marks Warwick's
 *  coverage as partial (src/db/seedWarwick.ts). Running it again changes nothing. Existing
 *  projects keep their pathways until regenerated. */
import 'dotenv/config';
import { all } from '../src/db/firestore.js';
import { seedWarwick } from '../src/db/seedWarwick.js';

const apply = process.argv.includes('--apply');
const types = await all<any>('approval_types');
if (types.some(t => String(t.code).startsWith('warwick_'))) {
  console.log('Warwick local data already present; nothing to do.');
} else if (!apply) {
  console.log('Would add Warwick local data: 5 agencies, 6 official sources, 7 approval types; coverage_status -> partial.');
  console.log('Run with --apply to write.');
} else {
  await seedWarwick();
  console.log('Added Warwick local data.');
}
process.exit(0);
