const APP_CONFIG = Object.freeze({
  DEFAULT_PORT: 5000,
  DEFAULT_DATABASE_ID: '(default)',
  APP_NAME: 'Studify Server',
  HEALTH_MESSAGE: 'Studify server is running!',
  HEALTH_STATUS_OK: 'ok',
  HEALTH_STATUS_ERROR: 'error',
  SERVER_URL_PREFIX: 'http://localhost:',
  SERVER_LISTENING_LABEL: '🚀 Studify server listening on',
  FIRESTORE_CONNECTED_LABEL: '✅ Connected to Firestore',
  FIRESTORE_FAILED_LABEL: '❌ Firestore connection failed:',
  BOOTSTRAP_ERROR_LABEL: 'Server bootstrap failed',
  UNHANDLED_REJECTION_LABEL: 'Unhandled Promise Rejection',
  UNCAUGHT_EXCEPTION_LABEL: 'Uncaught Exception',
  SERVICE_ACCOUNT_FILENAME: 'serviceAccountKey.json',
});

const PROCESS_EVENTS = Object.freeze({
  UNHANDLED_REJECTION: 'unhandledRejection',
  UNCAUGHT_EXCEPTION: 'uncaughtException',
});

const STATUS_THEME = Object.freeze({
  BG_PRIMARY: '#0f172a',
  BG_CARD: '#1e293b',
  BORDER_COLOR: '#334155',
  TEXT_PRIMARY: '#f8fafc',
  TEXT_MUTED: '#94a3b8',
  SUCCESS_BG: '#052e16',
  SUCCESS_TEXT: '#4ade80',
  ERROR_BG: '#450a0a',
  ERROR_TEXT: '#f87171',
  ACCENT: '#38bdf8',
});

const CONTENT_TYPES = Object.freeze({
  HTML: 'html',
  JSON: 'json',
});

const HTTP_STATUS = Object.freeze({
  OK: 200,
  CREATED: 201,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  SERVICE_UNAVAILABLE: 503,
});

const ROUTE_PATHS = Object.freeze({
  ROOT: '/',
  SESSIONS: '/sessions',
  MATERIALS: '/materials',
  BOOKED_SESSIONS: '/booked-sessions',
  STUDENT_MATERIALS: '/student-materials',
  NOTES: '/notes',
  USERS: '/users',
  UPGRADE_REQUEST: '/upgrade-request',
  ADMIN_UPGRADE_REQUESTS: '/admin/upgrade-requests',
});

const COLLECTIONS = Object.freeze({
  SESSIONS: 'sessions',
  MATERIALS: 'materials',
  BOOKED_SESSIONS: 'bookedSessions',
  STUDENT_MATERIALS: 'studentMaterials',
  NOTES: 'notes',
  USERS: 'users',
  UPGRADE_REQUESTS: 'upgradeRequests',
});

const USER_ROLES = Object.freeze({
  STUDENT: 'student',
  TUTOR: 'tutor',
  MENTOR: 'mentor',
  ADMIN: 'admin',
});

const MATERIAL_READ_ROLES = Object.freeze([
  USER_ROLES.STUDENT,
  USER_ROLES.TUTOR,
  USER_ROLES.MENTOR,
  USER_ROLES.ADMIN,
]);

const MATERIAL_WRITE_ROLES = Object.freeze([
  USER_ROLES.TUTOR,
  USER_ROLES.MENTOR,
  USER_ROLES.ADMIN,
]);

const UPGRADE_STATUS = Object.freeze({
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
});

const HTTP_MESSAGES = Object.freeze({
  NOT_FOUND: 'Route not found',
  INTERNAL_ERROR: 'Internal server error',
});

module.exports = {
  APP_CONFIG,
  PROCESS_EVENTS,
  STATUS_THEME,
  CONTENT_TYPES,
  HTTP_STATUS,
  ROUTE_PATHS,
  COLLECTIONS,
  USER_ROLES,
  MATERIAL_READ_ROLES,
  MATERIAL_WRITE_ROLES,
  UPGRADE_STATUS,
  HTTP_MESSAGES,
};
