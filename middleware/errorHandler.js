const { HTTP_MESSAGES } = require('../utils/constants');
const { logger } = require('../utils/logger');

/**
 * Catch-all handler for unmatched routes.
 */
function notFoundHandler(req, res) {
  res.status(404).json({ message: HTTP_MESSAGES.NOT_FOUND });
}

/**
 * Centralized Express error-handling middleware.
 */
function errorHandler(err, req, res, _next) {
  res.locals.errorStack = err;
  logger.error(`Unhandled error on ${req.method} ${req.originalUrl || req.url}`, err);

  const status = err.statusCode || err.status || 500;
  const message = status >= 500 ? HTTP_MESSAGES.INTERNAL_ERROR : err.message;
  res.status(status).json({ message });
}

module.exports = { notFoundHandler, errorHandler };
