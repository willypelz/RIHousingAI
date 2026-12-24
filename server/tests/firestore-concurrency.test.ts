import { it, expect, afterAll } from 'vitest';
import { insert, all, col } from '../src/db/firestore.js';

/** Numeric ids come from a transaction on a per-collection counter (firestore.ts nextId). Concurrent
 *  inserts must still get distinct, consecutive ids. On the in-memory store this is trivially true;
 *  under npm run test:emulator it exercises Firestore transactions. */
const COLLECTION = `zz_concurrency_${Date.now()}`;

afterAll(async () => {
  for (const d of await all(COLLECTION)) await col(COLLECTION).doc(String(d.id)).delete();
  await col('_counters').doc(COLLECTION).delete().catch(() => {});
});

it('concurrent inserts get distinct, consecutive ids', async () => {
  const n = 40;
  const docs = await Promise.all(Array.from({ length: n }, (_, i) => insert(COLLECTION, { i })));
  const ids = docs.map(d => d.id).sort((a, b) => a - b);
  expect(new Set(ids).size).toBe(n);
  expect(ids[n - 1] - ids[0]).toBe(n - 1);
  expect((await all(COLLECTION)).length).toBe(n);
}, 120_000);
