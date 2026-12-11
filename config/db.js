const { getFirestore } = require('firebase-admin/firestore');
const { firebaseApp, firebaseInitError } = require('./firebase');
const { APP_CONFIG, COLLECTIONS } = require('../utils/constants');

function createUnavailableCollectionProxy(name, reason) {
  const err = reason || new Error(`Firestore unavailable for collection "${name}"`);
  return new Proxy(
    {},
    {
      get() {
        return () => {
          throw err;
        };
      },
    }
  );
}

const databaseId = process.env.FIRESTORE_DATABASE_ID;
const db = firebaseApp
  ? databaseId
    ? getFirestore(firebaseApp, databaseId)
    : getFirestore(firebaseApp)
  : null;

const collections = db
  ? {
      sessions: db.collection(COLLECTIONS.SESSIONS),
      materials: db.collection(COLLECTIONS.MATERIALS),
      bookedSessions: db.collection(COLLECTIONS.BOOKED_SESSIONS),
      studentMaterials: db.collection(COLLECTIONS.STUDENT_MATERIALS),
      notes: db.collection(COLLECTIONS.NOTES),
      users: db.collection(COLLECTIONS.USERS),
      upgradeRequests: db.collection(COLLECTIONS.UPGRADE_REQUESTS),
    }
  : {
      sessions: createUnavailableCollectionProxy(COLLECTIONS.SESSIONS, firebaseInitError),
      materials: createUnavailableCollectionProxy(COLLECTIONS.MATERIALS, firebaseInitError),
      bookedSessions: createUnavailableCollectionProxy(COLLECTIONS.BOOKED_SESSIONS, firebaseInitError),
      studentMaterials: createUnavailableCollectionProxy(COLLECTIONS.STUDENT_MATERIALS, firebaseInitError),
      notes: createUnavailableCollectionProxy(COLLECTIONS.NOTES, firebaseInitError),
      users: createUnavailableCollectionProxy(COLLECTIONS.USERS, firebaseInitError),
      upgradeRequests: createUnavailableCollectionProxy(COLLECTIONS.UPGRADE_REQUESTS, firebaseInitError),
    };

/**
 * Verify Firestore connectivity by listing root collections.
 * @returns {Promise<{ pinged: boolean, projectId: string | null, databaseId: string, error?: string }>}
 */
async function pingFirestore() {
  const targetDbId = (db && db.databaseId) || databaseId || APP_CONFIG.DEFAULT_DATABASE_ID;
  const projectId = (db && db.projectId) || null;

  if (!db) {
    return {
      pinged: false,
      projectId,
      databaseId: targetDbId,
      error: firebaseInitError ? firebaseInitError.message : 'Firebase Admin is not initialized',
    };
  }

  try {
    await db.listCollections();
    return {
      pinged: true,
      projectId,
      databaseId: targetDbId,
    };
  } catch (error) {
    return {
      pinged: false,
      projectId,
      databaseId: targetDbId,
      error: error.message,
    };
  }
}

module.exports = { db, collections, pingFirestore };
