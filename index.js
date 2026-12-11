require('dotenv').config();

// Firebase must be initialized before any route or db module loads
require('./config/firebase');

const express = require('express');
const cors = require('cors');

const { pingFirestore } = require('./config/db');
const {
  APP_CONFIG,
  PROCESS_EVENTS,
  CONTENT_TYPES,
  HTTP_STATUS,
  ROUTE_PATHS,
} = require('./utils/constants');
const { logger, requestLogger } = require('./utils/logger');
const {
  renderStatusPage,
  formatFirestoreLog,
  formatServerListeningLog,
} = require('./utils/statusPage');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

const sessionsRouter = require('./routes/sessions');
const materialsRouter = require('./routes/materials');
const bookedSessionsRouter = require('./routes/bookedSessions');
const studentMaterialsRouter = require('./routes/studentMaterials');
const notesRouter = require('./routes/notes');
const usersRouter = require('./routes/users');
const upgradeRequestsRouter = require('./routes/upgradeRequests');
const paymentsRouter = require('./routes/payments');

const app = express();
const PORT = process.env.PORT || APP_CONFIG.DEFAULT_PORT;

app.use(cors());
app.use(express.json());
app.use(requestLogger);

app.get(ROUTE_PATHS.ROOT, async (req, res) => {
  const firestore = await pingFirestore();
  const statusCode = firestore.pinged
    ? HTTP_STATUS.OK
    : HTTP_STATUS.SERVICE_UNAVAILABLE;

  if (req.accepts([CONTENT_TYPES.JSON, CONTENT_TYPES.HTML]) === CONTENT_TYPES.HTML) {
    return res.status(statusCode).send(renderStatusPage({ firestore, port: PORT }));
  }

  return res.status(statusCode).json({
    status: firestore.pinged
      ? APP_CONFIG.HEALTH_STATUS_OK
      : APP_CONFIG.HEALTH_STATUS_ERROR,
    message: APP_CONFIG.HEALTH_MESSAGE,
    firestore,
  });
});

app.use(ROUTE_PATHS.SESSIONS, sessionsRouter);
app.use(ROUTE_PATHS.MATERIALS, materialsRouter);
app.use(ROUTE_PATHS.BOOKED_SESSIONS, bookedSessionsRouter);
app.use(ROUTE_PATHS.STUDENT_MATERIALS, studentMaterialsRouter);
app.use(ROUTE_PATHS.NOTES, notesRouter);
app.use(ROUTE_PATHS.USERS, usersRouter);
app.use(ROUTE_PATHS.UPGRADE_REQUEST, upgradeRequestsRouter);
app.use(ROUTE_PATHS.ADMIN_UPGRADE_REQUESTS, upgradeRequestsRouter);
app.use(ROUTE_PATHS.ROOT, paymentsRouter);

app.use(notFoundHandler);
app.use(errorHandler);

async function bootstrap() {
  const firestore = await pingFirestore();
  const logMessage = formatFirestoreLog(firestore);
  if (firestore.pinged) {
    logger.info(logMessage);
  } else {
    logger.error(logMessage);
  }

  app.listen(PORT, () => {
    logger.info(formatServerListeningLog(PORT));
  });
}

if (require.main === module) {
  process.on(PROCESS_EVENTS.UNHANDLED_REJECTION, (reason) => {
    logger.error(APP_CONFIG.UNHANDLED_REJECTION_LABEL, reason);
  });

  process.on(PROCESS_EVENTS.UNCAUGHT_EXCEPTION, (error) => {
    logger.error(APP_CONFIG.UNCAUGHT_EXCEPTION_LABEL, error);
    process.exit(1);
  });

  bootstrap().catch((error) => {
    logger.error(APP_CONFIG.BOOTSTRAP_ERROR_LABEL, error);
  });
}

module.exports = app;
