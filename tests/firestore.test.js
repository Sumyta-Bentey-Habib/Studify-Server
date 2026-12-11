const test = require('node:test');
const assert = require('node:assert/strict');
const {
  isValidDocId,
  normalizeValue,
  serializeDoc,
  createDoc,
  getDocById,
  updateDocById,
  deleteDocById,
} = require('../utils/firestore');

function makeMockCollection(seed = {}) {
  const store = new Map(Object.entries(seed));
  let seq = 1;

  function makeDocRef(id) {
    return {
      id,
      async get() {
        const exists = store.has(id);
        const data = store.get(id);
        return {
          id,
          exists,
          data: () => (exists ? { ...data } : undefined),
        };
      },
      async update(updates) {
        const current = store.get(id) || {};
        store.set(id, { ...current, ...updates });
      },
      async delete() {
        store.delete(id);
      },
    };
  }

  return {
    store,
    doc: (id) => makeDocRef(id),
    async add(data) {
      const id = `doc-${seq++}`;
      store.set(id, { ...data });
      return makeDocRef(id);
    },
  };
}

test('isValidDocId validates safe Firestore document IDs', () => {
  assert.equal(isValidDocId('abc123'), true);
  assert.equal(isValidDocId('user_1-a'), true);
  assert.equal(isValidDocId(''), false);
  assert.equal(isValidDocId('  abc'), false);
  assert.equal(isValidDocId('a/b'), false);
  assert.equal(isValidDocId('.'), false);
  assert.equal(isValidDocId('..'), false);
  assert.equal(isValidDocId(123), false);
});

test('normalizeValue converts Date and Firestore-like Timestamp to ISO strings', () => {
  const date = new Date('2026-01-01T00:00:00.000Z');
  const fakeTimestamp = { toDate: () => date };

  const result = normalizeValue({
    createdAt: fakeTimestamp,
    bookedAt: date,
    nested: [{ updatedAt: fakeTimestamp }],
    title: 'Math',
  });

  assert.deepEqual(result, {
    createdAt: '2026-01-01T00:00:00.000Z',
    bookedAt: '2026-01-01T00:00:00.000Z',
    nested: [{ updatedAt: '2026-01-01T00:00:00.000Z' }],
    title: 'Math',
  });
});

test('serializeDoc returns null for missing snapshots and includes id and _id for existing ones', () => {
  assert.equal(serializeDoc({ exists: false }), null);
  assert.deepEqual(
    serializeDoc({
      id: 's1',
      exists: true,
      data: () => ({ name: 'Physics' }),
    }),
    { id: 's1', _id: 's1', name: 'Physics' }
  );
});

test('CRUD helpers create, read, update, and delete documents properly', async () => {
  const col = makeMockCollection();

  const created = await createDoc(col, { title: 'Chemistry' });
  assert.equal(created.acknowledged, true);
  assert.equal(created.insertedId, 'doc-1');
  assert.equal(created.id, 'doc-1');
  assert.equal(created._id, 'doc-1');
  assert.equal(created.title, 'Chemistry');

  const fetched = await getDocById(col, 'doc-1');
  assert.deepEqual(fetched, { id: 'doc-1', _id: 'doc-1', title: 'Chemistry' });

  assert.equal(await updateDocById(col, 'missing', { title: 'X' }), false);
  assert.equal(await updateDocById(col, 'doc-1', { title: 'Organic Chem' }), true);
  assert.equal((await getDocById(col, 'doc-1')).title, 'Organic Chem');

  assert.equal(await deleteDocById(col, 'missing'), false);
  assert.equal(await deleteDocById(col, 'doc-1'), true);
  assert.equal(await getDocById(col, 'doc-1'), null);
});
