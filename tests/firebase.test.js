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

  // 1. Raw JSON string
  process.env.FIREBASE_SERVICE_KEY = JSON.stringify({ project_id: 'raw-json-project' });
  assert.equal(loadServiceAccount().project_id, 'raw-json-project');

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
