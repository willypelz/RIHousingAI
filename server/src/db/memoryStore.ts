/** In-memory stand-in for the Firestore data layer, used by the test suite so tests never
 *  read or write the live database. It exports the same functions as firestore.ts, plus a
 *  minimal `db` covering what fileStore.ts uses. vitest.config.ts swaps it in for
 *  firestore.js unless TEST_FIRESTORE=live is set. */
type Doc = Record<string, any>;
const collections = new Map<string, Map<string, Doc>>();
const counters = new Map<string, number>();
const store = (name: string) => {
  let c = collections.get(name);
  if (!c) { c = new Map(); collections.set(name, c); }
  return c;
};
const clone = <T>(v: T): T => structuredClone(v);

const snapshotOf = (name: string, entries: [string, Doc][]) => ({
  empty: entries.length === 0,
  docs: entries.map(([key, d]) => ({ id: key, data: () => clone(d), ref: { _col: name, _key: key } })),
});

const docRef = (name: string, key: string) => ({
  _col: name, _key: key,
  async get() { const d = store(name).get(key); return { exists: !!d, data: () => (d ? clone(d) : undefined) }; },
  async set(data: Doc) { store(name).set(key, clone(data)); },
  async update(data: Doc) { const d = store(name).get(key); if (!d) throw new Error(`No document ${name}/${key}`); Object.assign(d, clone(data)); },
  async delete() { store(name).delete(key); },
});

const collectionRef = (name: string) => ({
  doc: (key: string) => docRef(name, key),
  where: (field: string, _op: '==', value: any) => ({
    async get() { return snapshotOf(name, [...store(name).entries()].filter(([, d]) => d[field] === value)); },
  }),
  async get() { return snapshotOf(name, [...store(name).entries()]); },
});

export const db = {
  collection: collectionRef,
  batch() {
    const ops: (() => void)[] = [];
    return {
      set(ref: any, data: Doc) { ops.push(() => store(ref._col).set(ref._key, clone(data))); },
      delete(ref: any) { ops.push(() => store(ref._col).delete(ref._key)); },
      async commit() { ops.forEach(op => op()); },
    };
  },
  settings(_: unknown) {},
};

export const col = (name: string) => collectionRef(name);

/** Clears every collection and counter (for tests that need a fresh store). */
export function resetMemoryStore() { collections.clear(); counters.clear(); }

export async function nextId(collection: string): Promise<number> {
  const next = (counters.get(collection) || 0) + 1;
  counters.set(collection, next);
  return next;
}

export async function insert(collection: string, data: Record<string, any>): Promise<any> {
  const id = await nextId(collection);
  const doc = { id, ...data };
  store(collection).set(String(id), clone(doc));
  return doc;
}

export async function getById<T = any>(collection: string, id: number | string): Promise<T | null> {
  const d = store(collection).get(String(id));
  return d ? (clone(d) as T) : null;
}

export async function updateById(collection: string, id: number | string, data: Record<string, any>): Promise<any | null> {
  const d = store(collection).get(String(id));
  if (!d) return null;
  Object.assign(d, clone(data));
  return clone(d);
}

export async function where<T = any>(collection: string, field: string, value: any): Promise<T[]> {
  return [...store(collection).values()].filter(d => d[field] === value).map(d => clone(d) as T);
}

export async function all<T = any>(collection: string): Promise<T[]> {
  return [...store(collection).values()].map(d => clone(d) as T);
}

export async function deleteWhere(collection: string, field: string, value: any): Promise<void> {
  const c = store(collection);
  for (const [k, d] of [...c.entries()]) if (d[field] === value) c.delete(k);
}

export const now = () => new Date().toISOString();
export const today = () => new Date().toISOString().slice(0, 10);

export function sortBy<T>(rows: T[], key: keyof T, dir: 'asc' | 'desc' = 'asc'): T[] {
  return [...rows].sort((a: any, b: any) => {
    const av = a[key] ?? '', bv = b[key] ?? '';
    return (av < bv ? -1 : av > bv ? 1 : 0) * (dir === 'asc' ? 1 : -1);
  });
}

export function indexBy<T extends { id: number }>(rows: T[]): Record<number, T> {
  return Object.fromEntries(rows.map(r => [r.id, r]));
}
