<div align="center">

# Studify Server

**Modular REST API powering the Studify learning platform — built with Express 5, Firebase Auth, Cloud Firestore, and Stripe.**

![Node.js](https://img.shields.io/badge/Node.js-CommonJS-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-5.x-000000?style=for-the-badge&logo=express&logoColor=white)
![Cloud Firestore](https://img.shields.io/badge/Cloud_Firestore-NoSQL-FFCA28?style=for-the-badge&logo=firebase&logoColor=black)
![Stripe](https://img.shields.io/badge/Stripe-Checkout-635BFF?style=for-the-badge&logo=stripe&logoColor=white)
![Vercel](https://img.shields.io/badge/Vercel-Ready-000000?style=for-the-badge&logo=vercel&logoColor=white)

</div>

---

## Tech Stack

| Layer | Technology | Version | Role |
| --- | --- | --- | --- |
| **Runtime** | Node.js (CommonJS) | Built-in `node:test` | App execution, syntax checks, unit/integration tests |
| **Web Framework** | Express | `^5.1.0` | Routing, JSON middleware, async error propagation |
| **Database** | Cloud Firestore (`firebase-admin`) | `^14.5.0` | Document persistence & atomic role-upgrade transactions |
| **Authentication** | Firebase Auth (`firebase-admin/auth`) | `^14.5.0` | Stateless Bearer ID token verification |
| **Payments** | Stripe SDK | `^18.3.0` | Checkout session creation & payment confirmation |
| **Utilities** | `cors`, `dotenv` | `^2.8.5` / `^17.2.0` | CORS headers & `.env` loading |
| **Hosting** | Vercel (`@vercel/node`) | `vercel.json` | Serverless deployment |

---

## System Architecture

```mermaid
flowchart TB
  subgraph Client["Client Layer"]
    Web["Studify Web App (React + Vite)"]
  end

  subgraph Gateway["Express Gateway (index.js)"]
    CORS["CORS & JSON Parser"]
    Log["Terminal Request Logger (utils/logger.js)"]
    Health["Health Status Page / JSON (GET /)"]
    Auth["Firebase Token Guard (middleware/auth.js)"]
    IdGuard["Doc ID Validator (middleware/validateId.js)"]
    Err["Error & 404 Handler (middleware/errorHandler.js)"]
  end

  subgraph Routes["Feature Routers (routes/)"]
    Public["Public Reads: /sessions, /materials"]
    Protected["Protected: /notes, /booked-sessions, /student-materials, /users, /upgrade-request"]
    Pay["Stripe Routes: /create-checkout-session, /verify-payment-session"]
  end

  subgraph Services["Firebase & External Services"]
    Helpers["Firestore Helpers (utils/firestore.js)"]
    Firestore[("Cloud Firestore (studify-749d1)")]
    FBAuth["Firebase Auth"]
    Stripe["Stripe Checkout API"]
  end

  Web -->|"HTTP + Bearer JWT"| CORS --> Log
  Log --> Health -->|"pingFirestore()"| Firestore
  Log --> Public --> Helpers
  Log --> Auth -->|"verifyIdToken()"| FBAuth
  Auth --> IdGuard --> Protected --> Helpers
  Auth --> Pay --> Stripe
  Pay --> Helpers
  Helpers --> Firestore
  Routes -.->|"Exceptions"| Err

  style Client fill:#1e293b,stroke:#38bdf8,color:#f8fafc
  style Gateway fill:#0f172a,stroke:#6366f1,color:#f8fafc
  style Routes fill:#1e1b4b,stroke:#a855f7,color:#f8fafc
  style Services fill:#052e16,stroke:#4ade80,color:#f8fafc
```

---

## Firestore Data Model

```mermaid
erDiagram
  users {
    string id PK
    string name
    string email
    string role
    timestamp createdAt
  }
  sessions {
    string id PK
    string title
    number fee
  }
  bookedSessions {
    string id PK
    string sessionId FK
    string studentEmail
    boolean paid
    timestamp bookedAt
  }
  upgradeRequests {
    string id PK
    string userId FK
    string message
    string status
    timestamp createdAt
  }
  notes {
    string id PK
    string title
    string content
    string userEmail
    timestamp createdAt
  }
  materials {
    string id PK
  }
  studentMaterials {
    string id PK
    string userEmail
    timestamp createdAt
  }

  users ||--o{ upgradeRequests : "submits"
  sessions ||--o{ bookedSessions : "booked as"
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
| **Materials** | `GET /materials` | Optional | Public metadata (`hasDriveResource`, `hasExternalResource`, no private links) when unauthenticated; full records when authenticated |
| | `GET /materials/:id` | Yes (`student`/`tutor`/`mentor`/`admin`) | Get full authorized material details (`404` `{ message: "Material not found" }` if missing) |
| | `POST /materials` | Yes (`tutor`/`mentor`/`admin`) | Create a material with validated `http(s)://` URLs and creator metadata |
| | `DELETE /materials/:id` | Yes (`admin` or owning mentor) | Delete a material |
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

## Resource Delivery & Storage Security

Currently, Studify stores mentor-submitted external URLs (`imageUrl` hosted on ImgBB, `driveLink` on Google Drive, and `otherLink` external URLs) rather than files in a private object bucket (such as Firebase Storage, S3, or R2). Because `GET /materials` strips `driveLink` and `otherLink` for unauthenticated visitors and `GET /materials/:id` requires a verified Firebase ID token, unauthenticated catalog visitors cannot discover those URLs through the API. However, if a mentor pastes a publicly shared Google Drive link, anyone who already possesses that direct URL can still open it in Google Drive unless Drive permissions or private signed-URL object storage are enforced.

---

## Deployment (Vercel)

`vercel.json` routes all requests to `index.js` using `@vercel/node`. Because `serviceAccountKey.json` is gitignored, set `FIREBASE_SERVICE_KEY` in your Vercel project environment variables to the single-line contents of your service account JSON (alongside `CLIENT_URL`, `STRIPE_SECRET_KEY`, and optionally `FIRESTORE_DATABASE_ID`).
