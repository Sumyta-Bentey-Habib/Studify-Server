const test = require('node:test');
const assert = require('node:assert/strict');
const { PassThrough } = require('node:stream');
const http = require('node:http');
const Module = require('node:module');
const { isValidHttpUrl } = require('../utils/validation');

function createMemoryCollection(initial = {}) {
  const store = new Map(Object.entries(initial));
  let counter = 1;

  function makeSnap(id) {
    const exists = store.has(id);
    const value = store.get(id);
    return {
      id,
      exists,
      data: () => (exists ? { ...value } : undefined),
    };
  }

  function makeDocRef(id) {
    return {
      id,
      async get() {
        return makeSnap(id);
      },
      async update(updates) {
        store.set(id, { ...store.get(id), ...updates });
      },
      async delete() {
        store.delete(id);
      },
    };
  }

  function buildQuery(filters = [], maxLimit = Infinity) {
    return {
      where(field, op, value) {
        return buildQuery([...filters, { field, op, value }], maxLimit);
      },
      limit(n) {
        return buildQuery(filters, n);
      },
      async get() {
        let docs = [];
        for (const [id, data] of store.entries()) {
          const matches = filters.every(
            ({ field, op, value }) => op === '==' && data[field] === value
          );
          if (matches) docs.push(makeSnap(id));
        }
        if (Number.isFinite(maxLimit)) {
          docs = docs.slice(0, maxLimit);
        }
        return { empty: docs.length === 0, docs };
      },
    };
  }

  return {
    store,
    doc: (id) => makeDocRef(id),
    async add(data) {
      const id = `mat-${counter++}`;
      store.set(id, { ...data });
      return makeDocRef(id);
    },
    where(field, op, value) {
      return buildQuery([{ field, op, value }]);
    },
    async get() {
      return buildQuery().get();
    },
  };
}

function dispatch(app, method, url, { token, body } = {}) {
  return new Promise((resolve, reject) => {
    const socket = new PassThrough();
    const req = new http.IncomingMessage(socket);
    req.method = method;
    req.url = url;
    req.headers = { host: 'localhost' };

    const payload = body !== undefined ? Buffer.from(JSON.stringify(body)) : null;
    if (token) req.headers.authorization = `Bearer ${token}`;
    if (payload) {
      req.headers['content-type'] = 'application/json';
      req.headers['content-length'] = String(payload.length);
    }

    const res = new http.ServerResponse(req);
    const chunks = [];
    res.assignSocket(socket);
    res.write = (chunk) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      return true;
    };
    res.end = (chunk) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      const raw = Buffer.concat(chunks).toString('utf8');
      const sepIdx = raw.indexOf('\r\n\r\n');
      const bodyStr = sepIdx !== -1 && raw.startsWith('HTTP/') ? raw.slice(sepIdx + 4) : raw;
      let parsed = bodyStr;
      try {
        parsed = JSON.parse(bodyStr);
      } catch {
        // Plain text
      }
      resolve({ status: res.statusCode, data: parsed });
      return res;
    };

    app(req, res, (err) => {
      if (err) reject(err);
    });

    process.nextTick(() => {
      if (payload) req.push(payload);
      req.push(null);
    });
  });
}

test('isValidHttpUrl accepts http/https URLs and rejects unsafe schemes', () => {
  assert.equal(isValidHttpUrl('https://drive.google.com/file/d/123'), true);
  assert.equal(isValidHttpUrl('http://i.ibb.co/abc/img.png'), true);
  assert.equal(isValidHttpUrl('javascript:alert(1)'), false);
  assert.equal(isValidHttpUrl('data:text/html,<script>'), false);
  assert.equal(isValidHttpUrl('not-a-url'), false);
  assert.equal(isValidHttpUrl(''), false);
});

test('Protected study materials API enforces metadata stripping, auth, roles, and URL validation', async () => {
  const collections = {
    sessions: createMemoryCollection(),
    materials: createMemoryCollection({
      'seed-1': {
        subjectName: 'Algorithms',
        title: 'Graph Traversal',
        description: 'BFS and DFS guide',
        imageUrl: 'https://i.ibb.co/example/graph.png',
        driveLink: 'https://drive.google.com/file/d/secret-drive-id',
        otherLink: 'https://example.com/extra-notes',
        signedDownloadUrl: 'https://storage.example.com/signed',
        creatorEmail: 'mentor1@example.com',
        createdAt: new Date('2026-01-10T10:00:00.000Z'),
      },
    }),
    bookedSessions: createMemoryCollection(),
    studentMaterials: createMemoryCollection(),
    notes: createMemoryCollection(),
    users: createMemoryCollection({
      'u-student': { name: 'Student User', email: 'student@example.com', role: 'student' },
      'u-mentor-1': { name: 'Mentor One', email: 'mentor1@example.com', role: 'mentor' },
      'u-mentor-2': { name: 'Mentor Two', email: 'mentor2@example.com', role: 'tutor' },
      'u-admin': { name: 'Admin User', email: 'admin@example.com', role: 'admin' },
      'u-banned': { name: 'Banned User', email: 'banned@example.com', role: 'suspended' },
    }),
    upgradeRequests: createMemoryCollection(),
  };

  const memory = {
    db: {
      projectId: 'studify-test',
      databaseId: '(default)',
      listCollections: async () => [],
    },
    collections,
    pingFirestore: async () => ({ pinged: true, projectId: 'studify-test', databaseId: '(default)' }),
  };

  const originalLoad = Module._load;
  Module._load = function patchedLoad(requestId, parent, isMain) {
    if (requestId === 'firebase-admin/app') {
      return {
        getApps: () => [{ name: '[DEFAULT]' }],
        initializeApp: () => ({ name: '[DEFAULT]' }),
        cert: (x) => x,
      };
    }
    if (requestId === 'firebase-admin/auth') {
      return {
        getAuth: () => ({
          async verifyIdToken(token) {
            const map = {
              'student-token': { uid: 'u-student', email: 'student@example.com', name: 'Student User' },
              'mentor1-token': { uid: 'u-mentor-1', email: 'mentor1@example.com', name: 'Mentor One' },
              'mentor2-token': { uid: 'u-mentor-2', email: 'mentor2@example.com', name: 'Mentor Two' },
              'admin-token': { uid: 'u-admin', email: 'admin@example.com', name: 'Admin User' },
              'banned-token': { uid: 'u-banned', email: 'banned@example.com', name: 'Banned User' },
            };
            if (map[token]) return map[token];
            throw new Error('Invalid token');
          },
        }),
      };
    }
    if (requestId === 'firebase-admin/firestore') {
      return { getFirestore: () => memory.db };
    }
    return originalLoad.call(this, requestId, parent, isMain);
  };

  for (const key of Object.keys(require.cache)) {
    if (!key.includes('node_modules')) {
      delete require.cache[key];
    }
  }

  const dbPath = require.resolve('../config/db');
  require.cache[dbPath] = {
    id: dbPath,
    filename: dbPath,
    loaded: true,
    exports: memory,
  };

  const app = require('../index');
  Module._load = originalLoad;

  // 1. Unauthenticated GET /materials -> 200 with metadata only
  const publicList = await dispatch(app, 'GET', '/materials');
  assert.equal(publicList.status, 200);
  assert.equal(publicList.data.length, 1);
  assert.equal(publicList.data[0].id, 'seed-1');
  assert.equal(publicList.data[0]._id, 'seed-1');
  assert.equal(publicList.data[0].subjectName, 'Algorithms');
  assert.equal(publicList.data[0].hasDriveResource, true);
  assert.equal(publicList.data[0].hasExternalResource, true);
  assert.equal('driveLink' in publicList.data[0], false);
  assert.equal('otherLink' in publicList.data[0], false);
  assert.equal('signedDownloadUrl' in publicList.data[0], false);
  assert.equal('creatorEmail' in publicList.data[0], false);

  // Invalid token on GET /materials gracefully falls back to public metadata
  const invalidTokenList = await dispatch(app, 'GET', '/materials', { token: 'bad-token' });
  assert.equal(invalidTokenList.status, 200);
  assert.equal('driveLink' in invalidTokenList.data[0], false);

  // Authenticated GET /materials -> 200 with full fields
  const authedList = await dispatch(app, 'GET', '/materials', { token: 'student-token' });
  assert.equal(authedList.status, 200);
  assert.equal(authedList.data[0].driveLink, 'https://drive.google.com/file/d/secret-drive-id');
  assert.equal(authedList.data[0].otherLink, 'https://example.com/extra-notes');

  // 2. Unauthenticated GET /materials/:id -> 401
  const unauthDetail = await dispatch(app, 'GET', '/materials/seed-1');
  assert.equal(unauthDetail.status, 401);

  // Disallowed role on GET /materials/:id -> 403
  const forbiddenDetail = await dispatch(app, 'GET', '/materials/seed-1', { token: 'banned-token' });
  assert.equal(forbiddenDetail.status, 403);

  // 3. Authenticated GET /materials/:id -> 200 with full resource data
  const authedDetail = await dispatch(app, 'GET', '/materials/seed-1', { token: 'student-token' });
  assert.equal(authedDetail.status, 200);
  assert.equal(authedDetail.data.id, 'seed-1');
  assert.equal(authedDetail.data._id, 'seed-1');
  assert.equal(authedDetail.data.driveLink, 'https://drive.google.com/file/d/secret-drive-id');

  // 4. Authenticated GET /materials/nonexistent-id -> 404
  const missingDetail = await dispatch(app, 'GET', '/materials/nonexistent-id', {
    token: 'student-token',
  });
  assert.equal(missingDetail.status, 404);
  assert.deepEqual(missingDetail.data, { message: 'Material not found' });

  // 5. Role enforcement & URL validation on POST /materials
  const studentCreate = await dispatch(app, 'POST', '/materials', {
    token: 'student-token',
    body: {
      subjectName: 'Physics',
      imageUrl: 'https://i.ibb.co/example/phys.png',
    },
  });
  assert.equal(studentCreate.status, 403);

  const badUrlCreate = await dispatch(app, 'POST', '/materials', {
    token: 'mentor1-token',
    body: {
      subjectName: 'Physics',
      imageUrl: 'javascript:alert(1)',
    },
  });
  assert.equal(badUrlCreate.status, 400);

  const badDriveCreate = await dispatch(app, 'POST', '/materials', {
    token: 'mentor1-token',
    body: {
      subjectName: 'Physics',
      imageUrl: 'https://i.ibb.co/example/phys.png',
      driveLink: 'ftp://example.com/file',
    },
  });
  assert.equal(badDriveCreate.status, 400);

  const mentorCreate = await dispatch(app, 'POST', '/materials', {
    token: 'mentor1-token',
    body: {
      subjectName: 'Physics',
      title: 'Mechanics',
      imageUrl: 'https://i.ibb.co/example/phys.png',
      driveLink: 'https://drive.google.com/file/d/phys',
    },
  });
  assert.equal(mentorCreate.status, 201);
  assert.equal(mentorCreate.data.tutorName, 'Mentor One');
  assert.equal(mentorCreate.data.creatorEmail, 'mentor1@example.com');
  assert.ok(mentorCreate.data.createdAt);

  // 6. Role & ownership enforcement on DELETE /materials/:id
  const studentDelete = await dispatch(app, 'DELETE', `/materials/${mentorCreate.data.id}`, {
    token: 'student-token',
  });
  assert.equal(studentDelete.status, 403);

  const otherMentorDelete = await dispatch(app, 'DELETE', `/materials/${mentorCreate.data.id}`, {
    token: 'mentor2-token',
  });
  assert.equal(otherMentorDelete.status, 403);

  const ownerDelete = await dispatch(app, 'DELETE', `/materials/${mentorCreate.data.id}`, {
    token: 'mentor1-token',
  });
  assert.equal(ownerDelete.status, 200);

  const adminDeleteSeed = await dispatch(app, 'DELETE', '/materials/seed-1', {
    token: 'admin-token',
  });
  assert.equal(adminDeleteSeed.status, 200);
});
