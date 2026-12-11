const LOG_LEVELS = Object.freeze({
  INFO: 'INFO',
  WARN: 'WARN',
  ERROR: 'ERROR',
});

function formatTimestamp(date = new Date()) {
  return date.toISOString();
}

function formatErrorDetails(err) {
  if (!err) return '';
  if (err instanceof Error) {
    return err.stack || `${err.name}: ${err.message}`;
  }
  if (typeof err === 'object') {
    try {
      return JSON.stringify(err);
    } catch {
      return String(err);
    }
  }
  return String(err);
}

/**
 * Create a terminal logger instance with info, warn, and error methods.
 * Accepts an optional sink (defaults to global console) for testing.
 */
function createLogger(sink = console) {
  function write(level, icon, message, details) {
    const line = `[${formatTimestamp()}] ${icon} [${level}] ${message}`;
    const method = level === LOG_LEVELS.ERROR ? 'error' : level === LOG_LEVELS.WARN ? 'warn' : 'log';

    if (details !== undefined) {
      sink[method](line, details);
    } else {
      sink[method](line);
    }
  }

  return {
    info(message, details) {
      write(LOG_LEVELS.INFO, 'ℹ️ ', message, details);
    },
    warn(message, details) {
      write(LOG_LEVELS.WARN, '⚠️ ', message, details);
    },
    error(message, err) {
      const formatted = err !== undefined ? formatErrorDetails(err) : undefined;
      write(LOG_LEVELS.ERROR, '❌', message, formatted);
    },
  };
}

const logger = createLogger();

function extractErrorReason(body) {
  if (!body || typeof body !== 'object') return '';
  return body.message || body.error || '';
}

/**
 * Express middleware that logs every incoming request's method, URL,
 * status code, duration, and any 4xx/5xx error message to the terminal.
 */
function createRequestLogger(log = logger) {
  return (req, res, next) => {
    const start = process.hrtime.bigint();
    const originalJson = res.json.bind(res);

    res.json = (body) => {
      res.locals.responseBody = body;
      return originalJson(body);
    };

    res.on('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - start) / 1e6;
      const summary = `${req.method} ${req.originalUrl || req.url} -> ${res.statusCode} (${durationMs.toFixed(1)}ms)`;

      if (res.statusCode >= 500) {
        const reason = extractErrorReason(res.locals.responseBody);
        log.error(reason ? `${summary} | ${reason}` : summary, res.locals.errorStack);
      } else if (res.statusCode >= 400) {
        const reason = extractErrorReason(res.locals.responseBody);
        log.warn(reason ? `${summary} | ${reason}` : summary);
      } else {
        log.info(summary);
      }
    });

    next();
  };
}

const requestLogger = createRequestLogger();

module.exports = {
  LOG_LEVELS,
  createLogger,
  createRequestLogger,
  logger,
  requestLogger,
};
