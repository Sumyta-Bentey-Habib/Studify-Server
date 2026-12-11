# Studify Server

Backend API server for **Studify**, built with **Express 5**, **Firebase Admin SDK** (Auth + Cloud Firestore), and **Stripe**.

---

## Tech Stack

| Layer | Technology | Purpose |
| --- | --- | --- |
| **Runtime** | Node.js (CommonJS) | Server runtime & built-in `node --test` runner |
| **Web Framework** | Express `^5.1.0` | HTTP routing, JSON parsing, middleware pipeline |
| **Database** | Cloud Firestore (`firebase-admin` `^14.5.0`) | NoSQL document database & atomic transactions |
| **Authentication** | Firebase Auth (`firebase-admin/auth`) | Verifies client Firebase Bearer ID tokens |
| **Payments** | Stripe `^18.3.0` | Checkout session creation & payment verification |
| **Middleware & Config** | `cors` `^2.8.5`, `dotenv` `^17.2.0` | Cross-origin requests & `.env` configuration |
| **Deployment** | Vercel (`@vercel/node`) | Serverless Node deployment via `vercel.json` |

---

## Architecture Diagram

```mermaid
flowchart LR
  Client["Studify Client (React / Vite)"] -->|"HTTP + Bearer Token"| Entry["Express Server (index.js)"]
  Entry --> Logger["Request Logger (utils/logger.js)"]
  Logger --> Health["Health Check (GET /)"]
  Logger --> Auth["verifyFirebaseToken (middleware/auth.js)"]

  Health -->|"pingFirestore()"| Firestore[("Cloud Firestore")]
  Auth -->|"getAuth().verifyIdToken()"| FirebaseAuth["Firebase Auth"]

  Auth --> Routes["API Routes (/sessions, /notes, /users, ...)"]
  Entry -->|"Public GET /sessions, /materials"| Routes

  Routes --> Helpers["Firestore Helpers (utils/firestore.js)"]
  Helpers --> Firestore

  Routes -->|"Checkout & Verify"| Stripe["Stripe API"]
```

---

## Project Structure

```text
Studify-Server/
├── config/
│   ├── db.js                       # Firestore instance, collection refs, pingFirestore()
│   └── firebase.js                 # Firebase Admin initialization (JSON path, raw JSON, or default file)
├── middleware/
│   ├── auth.js                     # Firebase Bearer token verification (verifyFirebaseToken)
│   ├── errorHandler.js             # 404 and centralized Express error handlers
│   └── validateId.js               # Firestore document ID validation middleware
├── routes/
│   ├── bookedSessions.js           # /booked-sessions
│   ├── materials.js                # /materials
│   ├── notes.js                    # /notes
│   ├── payments.js                 # /create-checkout-session, /verify-payment-session
│   ├── sessions.js                 # /sessions
│   ├── studentMaterials.js         # /student-materials
│   ├── upgradeRequests.js          # /upgrade-request, /admin/upgrade-requests
│   └── users.js                    # /users
├── scripts/
│   └── check.js                    # Syntax (--syntax), lint (--lint), and build (--build) checks
├── tests/
│   ├── firebase.test.js            # Service account loading unit tests
│   ├── firestore.test.js           # Firestore helper unit tests
│   ├── logger.test.js              # Request & terminal logger unit tests
│   └── routes.test.js              # End-to-end route tests with in-memory mocks
├── utils/
│   ├── constants.js                # App config, routes, collection names, roles, statuses, theme
│   ├── firestore.js                # Shared Firestore CRUD & serialization helpers
│   ├── logger.js                   # Terminal logger & HTTP request/error logging middleware
│   └── statusPage.js               # HTML health page & formatted startup log helpers
├── .env.example
├── index.js                        # Express app entry point (default port: 5000)
├── package.json
├── serviceAccountKey.example.json  # Non-secret template for Firebase service account JSON
└── vercel.json                     # Vercel serverless routing configuration
```

---

## Getting Started

### 1. Install dependencies

```bash
npm install
```

### 2. Configure Firebase credentials

Place your Firebase service account JSON file at `./serviceAccountKey.json` (gitignored; see `serviceAccountKey.example.json` for the expected fields).

### 3. Configure environment variables

Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

```env
CLIENT_URL=http://localhost:5173
STRIPE_SECRET_KEY=sk_test_...
FIREBASE_SERVICE_KEY=
FIRESTORE_DATABASE_ID=
```

- **`CLIENT_URL`**: Frontend base URL used for Stripe Checkout success/cancel redirects.
- **`STRIPE_SECRET_KEY`**: Stripe secret API key.
- **`FIREBASE_SERVICE_KEY`** *(optional locally)*: Accepts either a JSON file path (e.g. `./serviceAccountKey.json`) or a single-line raw JSON string. When left empty, the server falls back to `./serviceAccountKey.json`.
- **`FIRESTORE_DATABASE_ID`** *(optional)*: Set only if targeting a named Firestore database instead of `(default)`.
- **`PORT`** *(optional)*: Defaults to `5000`.

### 4. Run the server

```bash
# Development (auto-restarts on file changes)
npm run dev

# Production
npm start
```

On startup, the server pings Firestore and logs connection status plus all incoming requests and `4xx`/`5xx` errors in the terminal. Opening `http://localhost:5000/` in a browser renders an HTML status card; API clients receive JSON (`200` when Firestore responds, `503` if unavailable).

---

## Scripts

| Command | Description |
| --- | --- |
| `npm start` | Start the server (`node index.js`) |
| `npm run dev` | Start in watch mode (`node --watch index.js`) |
| `npm run typecheck` | Run Node syntax check (`node --check`) on all JS files |
| `npm run lint` | Run syntax checks, dependency checks, and `index.js` clean-code checks |
| `npm run build` | Verify syntax and Express app initialization |
| `npm test` | Run all tests (`node --test tests/*.test.js`) |

---

## Firestore Collections

- `sessions`
- `materials`
- `bookedSessions`
- `studentMaterials`
- `notes`
- `users`
- `upgradeRequests`

> Documents returned by the API include both `id` and `_id` (and `POST` responses include `acknowledged: true` and `insertedId`) for client compatibility.

---

## API Endpoints

Protected routes require `Authorization: Bearer <firebase-id-token>`.

| Group | Method & Path | Auth | Description |
| --- | --- | --- | --- |
| **Health** | `GET /` | No | Server & Firestore ping status (HTML or JSON) |
| **Sessions** | `GET /sessions` | No | List all study sessions |
| | `GET /sessions/:id` | No | Get a single session by ID |
| | `POST /sessions` | Yes | Create a session |
| | `DELETE /sessions/:id` | Yes | Delete a session |
| **Materials** | `GET /materials` | No | List all materials |
| | `POST /materials` | Yes | Create a material |
| | `DELETE /materials/:id` | Yes | Delete a material |
| **Booked Sessions** | `GET /booked-sessions` | Yes | List bookings for the authenticated student |
| | `POST /booked-sessions` | Yes | Book a session (prevents duplicate bookings) |
| | `PATCH /booked-sessions/:id/mark-paid` | Yes | Mark a booking as paid |
| | `DELETE /booked-sessions/:id` | Yes | Cancel/delete a booking |
| **Student Materials** | `GET /student-materials` | Yes | List saved materials for the current user |
| | `POST /student-materials` | Yes | Save a material for the current user |
| **Notes** | `GET /notes` | Yes | List notes for the current user |
| | `POST /notes` | Yes | Create a note (`title`, `content`) |
| | `DELETE /notes/:id` | Yes | Delete a note |
| **Users** | `GET /users` | Yes | List all users |
| | `GET /users/:email` | Yes | Get user by email |
| | `POST /users` | Yes | Register user (defaults `role` to `student`) |
| | `PATCH /users/:id/role` | Yes | Update user role |
| | `DELETE /users/:id` | Yes | Delete a user |
| **Upgrade Requests** | `POST /upgrade-request` | Yes | Submit a mentor upgrade request |
| | `GET /admin/upgrade-requests` | Yes | List all upgrade requests |
| | `POST /admin/upgrade-requests/:id/approve` | Yes | Atomically approve request & promote user to `mentor` |
| | `POST /admin/upgrade-requests/:id/reject` | Yes | Reject an upgrade request |
| **Payments** | `POST /create-checkout-session` | Yes | Create a Stripe Checkout session |
| | `GET /verify-payment-session` | Yes | Verify Stripe payment and mark booking paid |

---

## Deployment (Vercel)

`vercel.json` routes all requests to `index.js` using `@vercel/node`. Because `serviceAccountKey.json` is gitignored, set `FIREBASE_SERVICE_KEY` in your Vercel project environment variables to the single-line contents of your service account JSON (alongside `CLIENT_URL`, `STRIPE_SECRET_KEY`, and optionally `FIRESTORE_DATABASE_ID`).
