const { getAuth } = require('firebase-admin/auth');
const { logger } = require('../utils/logger');

/**
 * Express middleware that verifies a Firebase Bearer ID token
 * and attaches the decoded user claims to `req.user`.
 */
async function verifyFirebaseToken(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.split(' ')[1];

  if (!token) {
    logger.warn(`Auth blocked ${req.method} ${req.originalUrl || req.url}: No token provided`);
    return res.status(401).json({ message: 'Unauthorized: No token provided' });
  }

  try {
    req.user = await getAuth().verifyIdToken(token);
    return next();
  } catch (error) {
    logger.error(`Token verification failed on ${req.method} ${req.originalUrl || req.url}`, error);
    return res.status(401).json({ message: 'Unauthorized: Invalid token' });
  }
}

module.exports = { verifyFirebaseToken };
