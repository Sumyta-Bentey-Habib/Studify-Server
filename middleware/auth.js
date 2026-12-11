const { getAuth } = require('firebase-admin/auth');

/**
 * Express middleware that verifies a Firebase Bearer ID token
 * and attaches the decoded user claims to `req.user`.
 */
async function verifyFirebaseToken(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ message: 'Unauthorized: No token provided' });
  }

  try {
    req.user = await getAuth().verifyIdToken(token);
    return next();
  } catch (error) {
    console.error('Token verification failed:', error);
    return res.status(401).json({ message: 'Unauthorized: Invalid token' });
  }
}

module.exports = { verifyFirebaseToken };
