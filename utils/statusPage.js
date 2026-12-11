const { APP_CONFIG, STATUS_THEME } = require('./constants');

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Render a clean HTML status page showing server and Firestore health.
 * @param {{ firestore: { pinged: boolean, projectId?: string | null, databaseId?: string, error?: string }, port: string | number }} params
 * @returns {string}
 */
function renderStatusPage({ firestore, port }) {
  const connected = Boolean(firestore?.pinged);
  const badgeBg = connected ? STATUS_THEME.SUCCESS_BG : STATUS_THEME.ERROR_BG;
  const badgeText = connected ? STATUS_THEME.SUCCESS_TEXT : STATUS_THEME.ERROR_TEXT;
  const statusLabel = connected ? 'Connected to Firestore' : 'Firestore Unavailable';
  const project = escapeHtml(firestore?.projectId || 'Unknown');
  const databaseId = escapeHtml(firestore?.databaseId || APP_CONFIG.DEFAULT_DATABASE_ID);
  const errorBlock = !connected && firestore?.error
    ? `<div class="row error"><span>Error</span><code>${escapeHtml(firestore.error)}</code></div>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${APP_CONFIG.APP_NAME} — Status</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      min-height: 100vh;
      display: grid;
      place-items: center;
      padding: 24px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: ${STATUS_THEME.BG_PRIMARY};
      color: ${STATUS_THEME.TEXT_PRIMARY};
    }
    .card {
      width: 100%;
      max-width: 480px;
      background: ${STATUS_THEME.BG_CARD};
      border: 1px solid ${STATUS_THEME.BORDER_COLOR};
      border-radius: 16px;
      padding: 28px;
      box-shadow: 0 20px 40px rgba(0, 0, 0, 0.35);
    }
    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 20px;
    }
    h1 { font-size: 1.25rem; font-weight: 600; }
    .badge {
      padding: 6px 12px;
      border-radius: 999px;
      font-size: 0.8rem;
      font-weight: 600;
      background: ${badgeBg};
      color: ${badgeText};
      white-space: nowrap;
    }
    .subtitle {
      color: ${STATUS_THEME.TEXT_MUTED};
      font-size: 0.92rem;
      margin-bottom: 20px;
    }
    .rows {
      display: flex;
      flex-direction: column;
      gap: 12px;
      border-top: 1px solid ${STATUS_THEME.BORDER_COLOR};
      padding-top: 16px;
    }
    .row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      font-size: 0.9rem;
    }
    .row span { color: ${STATUS_THEME.TEXT_MUTED}; }
    .row strong, .row code { color: ${STATUS_THEME.ACCENT}; font-weight: 600; }
    .row.error code { color: ${STATUS_THEME.ERROR_TEXT}; text-align: right; word-break: break-word; }
  </style>
</head>
<body>
  <main class="card">
    <div class="header">
      <h1>${APP_CONFIG.APP_NAME}</h1>
      <span class="badge">${statusLabel}</span>
    </div>
    <p class="subtitle">${APP_CONFIG.HEALTH_MESSAGE}</p>
    <section class="rows">
      <div class="row"><span>Database</span><strong>Cloud Firestore</strong></div>
      <div class="row"><span>Firebase Project</span><code>${project}</code></div>
      <div class="row"><span>Database ID</span><code>${databaseId}</code></div>
      <div class="row"><span>Port</span><code>${escapeHtml(port)}</code></div>
      ${errorBlock}
    </section>
  </main>
</body>
</html>`;
}

/**
 * Format a clean single-line Firestore connection message for server logs.
 */
function formatFirestoreLog(firestore) {
  if (firestore.pinged) {
    return `${APP_CONFIG.FIRESTORE_CONNECTED_LABEL} (project: ${firestore.projectId}, db: ${firestore.databaseId})`;
  }
  return `${APP_CONFIG.FIRESTORE_FAILED_LABEL} ${firestore.error}`;
}

/**
 * Format the startup server listening log message.
 */
function formatServerListeningLog(port) {
  return `${APP_CONFIG.SERVER_LISTENING_LABEL} ${APP_CONFIG.SERVER_URL_PREFIX}${port}`;
}

module.exports = { renderStatusPage, formatFirestoreLog, formatServerListeningLog };
