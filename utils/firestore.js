/**
 * Validate that a Firestore document ID is a non-empty single segment string.
 * Rejects slashes and relative path segments so IDs cannot traverse subcollections.
 * @param {unknown} id
 * @returns {boolean}
 */
function isValidDocId(id) {
  if (typeof id !== 'string') return false;
  const trimmed = id.trim();
  return (
    trimmed.length > 0 &&
    trimmed === id &&
    !id.includes('/') &&
    id !== '.' &&
    id !== '..'
  );
}

/**
 * Recursively normalize Firestore values (Timestamps, Dates, nested objects/arrays)
 * into JSON-friendly primitives.
 * @param {unknown} value
 * @returns {unknown}
 */
function normalizeValue(value) {
  if (value === null || value === undefined) return value;

  if (value instanceof Date) {
    return value.toISOString();
  }

  // Firestore Timestamp exposes toDate()
  if (typeof value === 'object' && typeof value.toDate === 'function') {
    return value.toDate().toISOString();
  }

  if (Array.isArray(value)) {
    return value.map(normalizeValue);
  }

  if (typeof value === 'object') {
    const normalized = {};
    for (const [key, entry] of Object.entries(value)) {
      normalized[key] = normalizeValue(entry);
    }
    return normalized;
  }

  return value;
}

/**
 * Convert a Firestore DocumentSnapshot into a plain object with `id` and `_id`.
 * @param {import('firebase-admin/firestore').DocumentSnapshot} docSnap
 * @returns {object | null}
 */
function serializeDoc(docSnap) {
  if (!docSnap || !docSnap.exists) return null;
  return {
    id: docSnap.id,
    _id: docSnap.id,
    ...normalizeValue(docSnap.data()),
  };
}

/**
 * Convert a Firestore QuerySnapshot into an array of serialized objects.
 * @param {import('firebase-admin/firestore').QuerySnapshot} querySnap
 * @returns {object[]}
 */
function serializeSnapshot(querySnap) {
  return querySnap.docs.map(serializeDoc);
}

/**
 * Fetch all documents in a collection.
 * @param {import('firebase-admin/firestore').CollectionReference} collectionRef
 * @returns {Promise<object[]>}
 */
async function listDocs(collectionRef) {
  const snapshot = await collectionRef.get();
  return serializeSnapshot(snapshot);
}

/**
 * Fetch a single document by ID, returning null if it does not exist.
 * @param {import('firebase-admin/firestore').CollectionReference} collectionRef
 * @param {string} id
 * @returns {Promise<object | null>}
 */
async function getDocById(collectionRef, id) {
  const docSnap = await collectionRef.doc(id).get();
  return serializeDoc(docSnap);
}

/**
 * Fetch all documents matching a single equality filter.
 * @param {import('firebase-admin/firestore').CollectionReference} collectionRef
 * @param {string} field
 * @param {unknown} value
 * @returns {Promise<object[]>}
 */
async function findDocsByField(collectionRef, field, value) {
  const snapshot = await collectionRef.where(field, '==', value).get();
  return serializeSnapshot(snapshot);
}

/**
 * Fetch the first document matching a single equality filter, or null.
 * @param {import('firebase-admin/firestore').CollectionReference} collectionRef
 * @param {string} field
 * @param {unknown} value
 * @returns {Promise<object | null>}
 */
async function findOneByField(collectionRef, field, value) {
  const snapshot = await collectionRef.where(field, '==', value).limit(1).get();
  if (snapshot.empty) return null;
  return serializeDoc(snapshot.docs[0]);
}

/**
 * Create a new document with an auto-generated Firestore ID.
 * Includes `acknowledged` and `insertedId` alongside `id`/`_id` for client compatibility.
 * @param {import('firebase-admin/firestore').CollectionReference} collectionRef
 * @param {object} data
 * @returns {Promise<object>}
 */
async function createDoc(collectionRef, data) {
  const docRef = await collectionRef.add(data);
  return {
    acknowledged: true,
    insertedId: docRef.id,
    id: docRef.id,
    _id: docRef.id,
    ...normalizeValue(data),
  };
}

/**
 * Update an existing document by ID; returns false if the document does not exist.
 * @param {import('firebase-admin/firestore').CollectionReference} collectionRef
 * @param {string} id
 * @param {object} updates
 * @returns {Promise<boolean>}
 */
async function updateDocById(collectionRef, id, updates) {
  const docRef = collectionRef.doc(id);
  const snap = await docRef.get();
  if (!snap.exists) return false;

  await docRef.update(updates);
  return true;
}

/**
 * Delete a document by ID; returns false if the document does not exist.
 * Checks existence first because Firestore delete() succeeds on missing docs.
 * @param {import('firebase-admin/firestore').CollectionReference} collectionRef
 * @param {string} id
 * @returns {Promise<boolean>}
 */
async function deleteDocById(collectionRef, id) {
  const docRef = collectionRef.doc(id);
  const snap = await docRef.get();
  if (!snap.exists) return false;

  await docRef.delete();
  return true;
}

module.exports = {
  isValidDocId,
  normalizeValue,
  serializeDoc,
  serializeSnapshot,
  listDocs,
  getDocById,
  findDocsByField,
  findOneByField,
  createDoc,
  updateDocById,
  deleteDocById,
};
