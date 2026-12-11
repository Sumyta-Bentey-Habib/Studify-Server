const { isValidDocId } = require('../utils/firestore');

/**
 * Middleware factory validating `req.params.id` as a safe Firestore document ID.
 * @param {string} label
 */
function validateDocId(label = 'ID') {
  return (req, res, next) => {
    if (!isValidDocId(req.params.id)) {
      return res.status(400).json({ message: `Invalid ${label}` });
    }
    return next();
  };
}

module.exports = { validateDocId };
