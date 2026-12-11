const { getFirestore } = require('firebase-admin/firestore');
const { firebaseApp } = require('./firebase');
const { APP_CONFIG, COLLECTIONS } = require('../utils/constants');

const databaseId = process.env.FIRESTORE_DATABASE_ID;
const db = databaseId
  ? getFirestore(firebaseApp, databaseId)
  : getFirestore(firebaseApp);

const collections = {
  sessions: db.collection(COLLECTIONS.SESSIONS),
  materials: db.collection(COLLECTIONS.MATERIALS),
  bookedSessions: db.collection(COLLECTIONS.BOOKED_SESSIONS),
  studentMaterials: db.collection(COLLECTIONS.STUDENT_MATERIALS),
  notes: db.collection(COLLECTIONS.NOTES),
  users: db.collection(COLLECTIONS.USERS),
  upgradeRequests: db.collection(COLLECTIONS.UPGRADE_REQUESTS),
};

/**
 * Verify Firestore connectivity by listing root collections.
 * @returns {Promise<{ pinged: boolean, projectId: string | null, databaseId: string, error?: string }>}
 */
async function pingFirestore() {
  const targetDbId = db.databaseId || APP_CONFIG.DEFAULT_DATABASE_ID;
  const projectId = db.projectId || null;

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
