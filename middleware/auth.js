const { getAuth } = require('firebase-admin/auth');
const { collections } = require('../config/db');
const { findOneByField } = require('../utils/firestore');
const { logger } = require('../utils/logger');

function extractBearerToken(req) {
  const authHeader = req.headers.authorization || '';
  const [scheme, token] = authHeader.split(' ');
  if (scheme !== 'Bearer' || !token) return null;
  return token;
}

/**
 * Express middleware that verifies a Firebase Bearer ID token
 * and attaches the decoded user claims to `req.user`.
 */
async function verifyFirebaseToken(req, res, next) {
  const token = extractBearerToken(req);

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

/**
 * Attach `req.user` when a valid Firebase Bearer token is provided;
 * otherwise continue with `req.user = null` for public endpoints.
 */
async function optionalFirebaseToken(req, res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    req.user = null;
    return next();
  }

  try {
    req.user = await getAuth().verifyIdToken(token);
  } catch (error) {
    logger.warn(`Optional auth ignored invalid token on ${req.method} ${req.originalUrl || req.url}`);
    req.user = null;
  }
  return next();
}

/**
 * Middleware factory enforcing that the authenticated user holds one of `allowedRoles`.
 * Resolves the role from the Firestore `users` collection (or Firebase custom claims).
 * @param {readonly string[]} allowedRoles
 */
function requireRoles(allowedRoles) {
  return async (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: 'Unauthorized: Authentication required' });
    }

    const userRecord = req.user.email
      ? await findOneByField(collections.users, 'email', req.user.email)
      : null;

    const resolvedRole = userRecord?.role || req.user.role || null;
    req.userRecord = userRecord;
    req.userRole = resolvedRole;

    if (!resolvedRole || !allowedRoles.includes(resolvedRole)) {
      logger.warn(
        `Forbidden ${req.method} ${req.originalUrl || req.url} for ${req.user.email || req.user.uid} (role: ${resolvedRole || 'none'})`
      );
      return res.status(403).json({ message: 'Forbidden: Insufficient permissions' });
    }

    return next();
  };
}

module.exports = {
  verifyFirebaseToken,
  optionalFirebaseToken,
  requireRoles,
};
