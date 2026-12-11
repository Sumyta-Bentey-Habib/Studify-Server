const fs = require('node:fs');
const path = require('node:path');
const { initializeApp, cert, getApps } = require('firebase-admin/app');
const { APP_CONFIG } = require('../utils/constants');

/**
 * Load Firebase service account credentials from `FIREBASE_SERVICE_KEY`
 * (either raw JSON or a path to a JSON file), falling back to `serviceAccountKey.json`.
 * @returns {object}
 */
function loadServiceAccount() {
  const configured = (process.env.FIREBASE_SERVICE_KEY || '').trim();

  if (configured.startsWith('{')) {
    return JSON.parse(configured);
  }

  const keyPath = configured
    ? path.isAbsolute(configured)
      ? configured
      : path.resolve(__dirname, '..', configured)
    : path.resolve(__dirname, '..', APP_CONFIG.SERVICE_ACCOUNT_FILENAME);

  if (!fs.existsSync(keyPath)) {
    throw new Error(`Missing Firebase service account file at ${keyPath}`);
  }

  return JSON.parse(fs.readFileSync(keyPath, 'utf8'));
}

/**
 * Initialize the default Firebase Admin app once using the service account JSON.
 */
function initFirebaseAdmin() {
  if (getApps().length > 0) {
    return getApps()[0];
  }

  const serviceAccount = loadServiceAccount();

  return initializeApp({
    credential: cert(serviceAccount),
  });
}

const firebaseApp = initFirebaseAdmin();

module.exports = { firebaseApp, initFirebaseAdmin, loadServiceAccount };
