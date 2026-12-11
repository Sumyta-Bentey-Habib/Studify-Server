const test = require('node:test');
const assert = require('node:assert/strict');
const { PassThrough } = require('node:stream');
const http = require('node:http');
const Module = require('node:module');

/**
 * Create an in-memory Firestore collection mock supporting
 * doc(), add(), get(), and chained where().limit().get().
 */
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
      __collection: store,
      async get() {
        return makeSnap(id);
      },
      async update(updates) {
        if (!store.has(id)) {
          throw new Error(`Document ${id} not found`);
        }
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
      const id = `id-${counter++}`;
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

function createMemoryDb() {
  const collections = {
    sessions: createMemoryCollection(),
    materials: createMemoryCollection(),
    bookedSessions: createMemoryCollection(),
    studentMaterials: createMemoryCollection(),
    notes: createMemoryCollection(),
    users: createMemoryCollection(),
    upgradeRequests: createMemoryCollection(),
  };

  let shouldFailPing = false;

  const db = {
    projectId: 'studify-test',
    databaseId: '(default)',
    async listCollections() {
      if (shouldFailPing) {
        throw new Error('Firestore unreachable');
      }
      return [];
    },
    async runTransaction(callback) {
      const tx = {
        async get(docRef) {
          return docRef.get();
        },
        update(docRef, updates) {
          const current = docRef.__collection.get(docRef.id) || {};
          docRef.__collection.set(docRef.id, { ...current, ...updates });
        },
      };
      return callback(tx);
    },
  };

  async function pingFirestore() {
    try {
      await db.listCollections();
      return {
        pinged: true,
        projectId: db.projectId,
        databaseId: db.databaseId,
      };
    } catch (error) {
      return {
        pinged: false,
        projectId: db.projectId,
        databaseId: db.databaseId,
        error: error.message,
      };
    }
  }

  return {
    db,
    collections,
    pingFirestore,
    setPingFailure(value) {
      shouldFailPing = value;
    },
  };
}

/**
 * Invoke an Express app in-process without binding a network socket.
 */
function dispatch(app, method, url, { token, body, accept } = {}) {
  return new Promise((resolve, reject) => {
    const socket = new PassThrough();
    const req = new http.IncomingMessage(socket);
    req.method = method;
    req.url = url;
    req.headers = { host: 'localhost' };

    const payload = body !== undefined ? Buffer.from(JSON.stringify(body)) : null;
    if (token) req.headers.authorization = `Bearer ${token}`;
    if (accept) req.headers.accept = accept;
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
      // Strip HTTP headers if ServerResponse serialized them into chunks
      const sepIdx = raw.indexOf('\r\n\r\n');
      const bodyStr = sepIdx !== -1 && raw.startsWith('HTTP/') ? raw.slice(sepIdx + 4) : raw;
      let parsed = bodyStr;
      try {
        parsed = JSON.parse(bodyStr);
      } catch {
        // Plain text response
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

test('Studify API routes work end-to-end with Firestore layer', async () => {
  const memory = createMemoryDb();

  process.env.STRIPE_SECRET_KEY = 'sk_test_mock';
  process.env.CLIENT_URL = 'https://studify.vercel.app/';

  let lastCheckoutPayload = null;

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
            if (token === 'valid-student-token') {
              return { uid: 'u1', email: 'student@example.com' };
            }
            if (token === 'valid-mentor-token') {
              return { uid: 'm1', email: 'mentor@example.com' };
            }
            if (token === 'valid-admin-token') {
              return { uid: 'a1', email: 'admin@example.com' };
            }
            if (token === 'blocked-user-token') {
              return { uid: 'b1', email: 'blocked@example.com' };
            }
            throw new Error('Invalid token');
          },
        }),
      };
    }
    if (requestId === 'firebase-admin/firestore') {
      return { getFirestore: () => memory.db };
    }
    if (requestId === 'stripe') {
      return function MockStripe() {
        return {
          checkout: {
            sessions: {
              async create(payload) {
                lastCheckoutPayload = payload;
                return { url: `https://stripe.test/pay/${payload.client_reference_id}` };
              },
              async retrieve(sessionId) {
                return {
                  payment_status: sessionId === 'cs_paid' ? 'paid' : 'unpaid',
                  client_reference_id: 'id-1',
                };
              },
            },
          },
        };
      };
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

  // 1. Health & Firestore ping check (JSON & HTML)
  const health = await dispatch(app, 'GET', '/');
  assert.equal(health.status, 200);
  assert.equal(health.data.status, 'ok');
  assert.equal(health.data.message, 'Studify server is running!');
  assert.deepEqual(health.data.firestore, {
    pinged: true,
    projectId: 'studify-test',
    databaseId: '(default)',
  });

  const htmlHealth = await dispatch(app, 'GET', '/', {
    accept: 'text/html,application/xhtml+xml,*/*;q=0.8',
  });
  assert.equal(htmlHealth.status, 200);
  assert.match(htmlHealth.data, /Connected to Firestore/);
  assert.match(htmlHealth.data, /studify-test/);

  memory.setPingFailure(true);
  const degraded = await dispatch(app, 'GET', '/');
  assert.equal(degraded.status, 503);
  assert.equal(degraded.data.status, 'error');
  assert.equal(degraded.data.firestore.pinged, false);
  assert.equal(degraded.data.firestore.error, 'Firestore unreachable');
  memory.setPingFailure(false);

  const unauth = await dispatch(app, 'GET', '/notes');
  assert.equal(unauth.status, 401);

  // 2. Sessions CRUD
  const createdSession = await dispatch(app, 'POST', '/sessions', {
    token: 'valid-admin-token',
    body: { title: 'Calculus 101', fee: 20 },
  });
  assert.equal(createdSession.status, 201);
  assert.equal(createdSession.data.title, 'Calculus 101');

  const sessionId = createdSession.data.id;
  const fetchedSession = await dispatch(app, 'GET', `/sessions/${sessionId}`);
  assert.equal(fetchedSession.status, 200);
  assert.equal(fetchedSession.data.id, sessionId);

  const missingSession = await dispatch(app, 'GET', '/sessions/nonexistent');
  assert.equal(missingSession.status, 404);

  // 3. Booked sessions & Stripe payment verification
  const booking = await dispatch(app, 'POST', '/booked-sessions', {
    token: 'valid-student-token',
    body: { sessionId },
  });
  assert.equal(booking.status, 201);
  assert.equal(booking.data.paid, false);
  assert.equal(booking.data.studentEmail, 'student@example.com');

  const dupBooking = await dispatch(app, 'POST', '/booked-sessions', {
    token: 'valid-student-token',
    body: { sessionId },
  });
  assert.equal(dupBooking.status, 409);

  const checkout = await dispatch(app, 'POST', '/create-checkout-session', {
    token: 'valid-student-token',
    body: { title: 'Calculus 101', amount: 2000, bookedSessionId: booking.data.id },
  });
  assert.equal(checkout.status, 200);
  assert.match(checkout.data.url, /stripe\.test/);
  assert.equal(
    lastCheckoutPayload.success_url,
    'https://studify.vercel.app/payment-success?session_id={CHECKOUT_SESSION_ID}'
  );
  assert.equal(lastCheckoutPayload.cancel_url, 'https://studify.vercel.app/cancel');

  const verified = await dispatch(app, 'GET', '/verify-payment-session?sessionId=cs_paid', {
    token: 'valid-student-token',
  });
  assert.equal(verified.status, 200);
  assert.equal(verified.data.paid, true);

  const bookingsList = await dispatch(app, 'GET', '/booked-sessions', {
    token: 'valid-student-token',
  });
  assert.equal(bookingsList.status, 200);
  assert.equal(bookingsList.data[0].paid, true);

  // 4. Users & Upgrade Request transaction
  const createdUser = await dispatch(app, 'POST', '/users', {
    token: 'valid-student-token',
    body: { name: 'Alice', email: 'student@example.com', role: 'admin' },
  });
  assert.equal(createdUser.status, 201);
  assert.equal(createdUser.data.role, 'student');

  const upgradeReq = await dispatch(app, 'POST', '/upgrade-request', {
    token: 'valid-student-token',
    body: { message: 'Please promote me' },
  });
  assert.equal(upgradeReq.status, 201);
  assert.equal(upgradeReq.data.request.userName, 'Alice');
  assert.equal(upgradeReq.data.request.userEmail, 'student@example.com');
  const reqId = upgradeReq.data.request.id;

  const adminList = await dispatch(app, 'GET', '/admin/upgrade-requests', {
    token: 'valid-admin-token',
  });
  assert.equal(adminList.status, 200);
  assert.equal(adminList.data[0].userName, 'Alice');
  assert.equal(adminList.data[0].userEmail, 'student@example.com');

  const approve = await dispatch(app, 'POST', `/admin/upgrade-requests/${reqId}/approve`, {
    token: 'valid-admin-token',
  });
  assert.equal(approve.status, 200);

  const upgradedUser = await dispatch(app, 'GET', '/users/student@example.com', {
    token: 'valid-admin-token',
  });
  assert.equal(upgradedUser.status, 200);
  assert.equal(upgradedUser.data.role, 'mentor');

  // 5. Notes & 404 fallback
  const note = await dispatch(app, 'POST', '/notes', {
    token: 'valid-student-token',
    body: { title: 'Week 1', content: 'Limits and derivatives' },
  });
  assert.equal(note.status, 201);
  assert.equal(note.data.acknowledged, true);
  assert.equal(note.data.insertedId, note.data.id);
  assert.equal(note.data._id, note.data.id);

  const notesList = await dispatch(app, 'GET', '/notes', {
    token: 'valid-student-token',
  });
  assert.equal(notesList.status, 200);
  assert.equal(notesList.data[0]._id, note.data.id);

  const delNote = await dispatch(app, 'DELETE', `/notes/${note.data._id}`, {
    token: 'valid-student-token',
  });
  assert.equal(delNote.status, 200);

  const delMissingNote = await dispatch(app, 'DELETE', `/notes/${note.data.id}`, {
    token: 'valid-student-token',
  });
  assert.equal(delMissingNote.status, 404);

  const unknownRoute = await dispatch(app, 'GET', '/unknown-route');
  assert.equal(unknownRoute.status, 404);
});
