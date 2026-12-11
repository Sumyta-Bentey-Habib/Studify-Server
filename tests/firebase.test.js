const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Module = require('node:module');

test('loadServiceAccount supports raw JSON, file path, and default serviceAccountKey.json', (t) => {
  const originalLoad = Module._load;
  const originalEnv = process.env.FIREBASE_SERVICE_KEY;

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
  const { loadServiceAccount } = require('../config/firebase');
  Module._load = originalLoad;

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
