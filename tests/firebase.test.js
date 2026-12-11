const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Module = require('node:module');

function loadFirebaseHelper() {
  const originalLoad = Module._load;
  Module._load = function patchedLoad(requestId, parent, isMain) {
    if (requestId === 'firebase-admin/app') {
      return {
        getApps: () => [{ name: '[DEFAULT]' }],
        initializeApp: () => ({ name: '[DEFAULT]' }),
        cert: (x) => x,
      };
    }
    return originalLoad.call(this, requestId, parent, isMain);
  };

  delete require.cache[require.resolve('../config/firebase')];
  const mod = require('../config/firebase');
  Module._load = originalLoad;
  return mod;
}

test('loadServiceAccount supports raw JSON, file path, and default serviceAccountKey.json', (t) => {
  const originalEnv = process.env.FIREBASE_SERVICE_KEY;
  const { loadServiceAccount } = loadFirebaseHelper();

  t.after(() => {
    if (originalEnv === undefined) {
      delete process.env.FIREBASE_SERVICE_KEY;
    } else {
      process.env.FIREBASE_SERVICE_KEY = originalEnv;
    }
  });

  // 1. Raw JSON string & private_key newline normalization
  process.env.FIREBASE_SERVICE_KEY = JSON.stringify({
    project_id: 'raw-json-project',
    private_key: 'line1\\nline2',
  });
  const rawLoaded = loadServiceAccount();
  assert.equal(rawLoaded.project_id, 'raw-json-project');
  assert.equal(rawLoaded.private_key, 'line1\nline2');

  // 1b. Pretty-printed / multi-line JSON pasted directly with wrapping quotes
  process.env.FIREBASE_SERVICE_KEY = `'{\n  "project_id": "multiline-project",\n  "private_key": "lineA\nlineB"\n}'`;
  const multilineLoaded = loadServiceAccount();
  assert.equal(multilineLoaded.project_id, 'multiline-project');
  assert.equal(multilineLoaded.private_key, 'lineA\nlineB');

  // 1c. Base64-encoded JSON
  process.env.FIREBASE_SERVICE_KEY = Buffer.from(
    JSON.stringify({ project_id: 'base64-project' })
  ).toString('base64');
  assert.equal(loadServiceAccount().project_id, 'base64-project');

  // 1d. Double-encoded JSON string
  process.env.FIREBASE_SERVICE_KEY = JSON.stringify(
    JSON.stringify({ project_id: 'double-encoded-project' })
  );
  assert.equal(loadServiceAccount().project_id, 'double-encoded-project');

  // 1e. Legacy FB_SERVICE_KEY fallback
  process.env.FIREBASE_SERVICE_KEY = '';
  process.env.FB_SERVICE_KEY = Buffer.from(
    JSON.stringify({ project_id: 'legacy-fb-key-project' })
  ).toString('base64');
  assert.equal(loadServiceAccount().project_id, 'legacy-fb-key-project');
  delete process.env.FB_SERVICE_KEY;

  // 2. Explicit JSON file path
  const tmpFile = path.join(os.tmpdir(), `studify-sa-${Date.now()}.json`);
  fs.writeFileSync(tmpFile, JSON.stringify({ project_id: 'file-path-project' }));
  t.after(() => fs.rmSync(tmpFile, { force: true }));

  process.env.FIREBASE_SERVICE_KEY = tmpFile;
  assert.equal(loadServiceAccount().project_id, 'file-path-project');

  // 3. Empty env falls back to root serviceAccountKey.json (or throws if missing)
  process.env.FIREBASE_SERVICE_KEY = '';
  const defaultPath = path.resolve(__dirname, '..', 'serviceAccountKey.json');
  if (fs.existsSync(defaultPath)) {
    assert.ok(loadServiceAccount().project_id);
  }
});

test('restorePem repairs flattened, compact-header, and space-separated PEM private keys', () => {
  const { restorePem } = loadFirebaseHelper();
  const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const validPem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();

  // Flatten newlines to spaces (common when pasting into env UIs)
  const flattenedWithSpaces = validPem.replace(/\n/g, ' ').trim();
  const restoredFromSpaces = restorePem(flattenedWithSpaces);
  assert.doesNotThrow(() => crypto.createPrivateKey(restoredFromSpaces));

  // Remove newlines altogether inside body & remove spaces in BEGIN header
  const compactHeaderAndBody = validPem
    .replace('-----BEGIN PRIVATE KEY-----', '-----BEGINPRIVATEKEY-----')
    .replace(/\n/g, '');
  const restoredFromCompact = restorePem(compactHeaderAndBody);
  assert.doesNotThrow(() => crypto.createPrivateKey(restoredFromCompact));
});
