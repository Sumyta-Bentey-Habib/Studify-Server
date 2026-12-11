const fs = require('node:fs');
const path = require('node:path');
const { initializeApp, cert, getApps } = require('firebase-admin/app');
const { APP_CONFIG } = require('../utils/constants');

function normalizePemLabel(label) {
  const compact = label.replace(/\s+/g, '').toUpperCase();
  if (compact === 'PRIVATEKEY') return 'PRIVATE KEY';
  if (compact === 'RSAPRIVATEKEY') return 'RSA PRIVATE KEY';
  if (compact === 'ECPRIVATEKEY') return 'EC PRIVATE KEY';
  return label.replace(/\s+/g, ' ').trim().toUpperCase();
}

/**
 * Restore valid multi-line PEM formatting even if an environment UI
 * escaped `\n`, stripped header spaces (`BEGINPRIVATEKEY`), or flattened line breaks.
 * @param {string} rawKey
 * @returns {string}
 */
function restorePem(rawKey) {
  const unescaped = rawKey.replace(/\\n/g, '\n').replace(/\r/g, '').trim();
  const match = unescaped.match(
    /^-----BEGIN\s*([A-Z0-9 ]+?)-----([\s\S]+?)-----END\s*([A-Z0-9 ]+?)-----$/i
  );

  if (!match) {
    return unescaped;
  }

  const [, rawStartLabel, body, rawEndLabel] = match;
  const label = normalizePemLabel(rawStartLabel || rawEndLabel);
  const compactBody = body.replace(/\s+/g, '');
  const lines = compactBody.match(/.{1,64}/g) || [];
  return `-----BEGIN ${label}-----\n${lines.join('\n')}\n-----END ${label}-----\n`;
}

function normalizePrivateKey(serviceAccount) {
  if (serviceAccount && typeof serviceAccount.private_key === 'string') {
    serviceAccount.private_key = restorePem(serviceAccount.private_key);
  }
  return serviceAccount;
}

function tryParseJson(raw) {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function unwrapQuotes(value) {
  if (
    (value.startsWith("'") && value.endsWith("'")) ||
    (value.startsWith('"') && value.endsWith('"'))
  ) {
    return value.slice(1, -1).trim();
  }
  return value;
}

/**
 * Parse a direct JSON string (supporting multi-line pasted JSON,
 * double-encoded JSON strings, and literal newlines inside private_key).
 */
function parseDirectServiceJson(raw) {
  const direct = tryParseJson(raw);
  if (typeof direct === 'string') {
    return parseDirectServiceJson(direct);
  }
  if (direct && typeof direct === 'object') {
    return normalizePrivateKey(direct);
  }

  // Some deploy UIs expand `\n` inside string values into real newlines
  const escapedControlNewlines = raw.replace(
    /"([^"\\]*(?:\\.[^"\\]*)*)"/gs,
    (match) => match.replace(/\r?\n/g, '\\n')
  );
  return normalizePrivateKey(JSON.parse(escapedControlNewlines));
}

/**
 * Load Firebase service account credentials from `FIREBASE_SERVICE_KEY` (or legacy `FB_SERVICE_KEY`),
 * supporting direct/multi-line JSON, base64-encoded JSON, or a JSON file path,
 * falling back to `serviceAccountKey.json`.
 * @returns {object}
 */
function loadServiceAccount() {
  const rawEnv = (
    process.env.FIREBASE_SERVICE_KEY ||
    process.env.FB_SERVICE_KEY ||
    process.env.GOOGLE_APPLICATION_CREDENTIALS ||
    ''
  ).trim();

  if (rawEnv.startsWith('"')) {
    const unescaped = tryParseJson(rawEnv);
    if (typeof unescaped === 'string') {
      return parseDirectServiceJson(unescaped.trim());
    }
  }

  const configured = unwrapQuotes(rawEnv);

  if (configured.startsWith('{')) {
    return parseDirectServiceJson(configured);
  }

  if (configured) {
    const looksLikeFilePath =
      configured.endsWith('.json') ||
      configured.includes('/') ||
      configured.includes('\\');

    if (!looksLikeFilePath) {
      const decoded = Buffer.from(configured, 'base64').toString('utf8');
      const parsed = tryParseJson(decoded);
      if (parsed && typeof parsed === 'object') {
        return normalizePrivateKey(parsed);
      }
    }
  }

  const keyPath = configured
    ? path.isAbsolute(configured)
      ? configured
      : path.resolve(__dirname, '..', configured)
    : path.resolve(__dirname, '..', APP_CONFIG.SERVICE_ACCOUNT_FILENAME);

  if (!fs.existsSync(keyPath)) {
    throw new Error(`Missing Firebase service account file at ${keyPath}`);
  }

  return normalizePrivateKey(JSON.parse(fs.readFileSync(keyPath, 'utf8')));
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

let firebaseApp = null;
let firebaseInitError = null;

try {
  firebaseApp = initFirebaseAdmin();
} catch (error) {
  firebaseInitError = error;
  console.error('Firebase Admin initialization error:', error.message);
}

module.exports = {
  firebaseApp,
  firebaseInitError,
  initFirebaseAdmin,
  loadServiceAccount,
  restorePem,
};
