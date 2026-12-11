/**
 * Validate that a value is a well-formed HTTP or HTTPS URL.
 * Rejects javascript:, data:, file:, and malformed URLs.
 * @param {unknown} value
 * @returns {boolean}
 */
function isValidHttpUrl(value) {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return false;

  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

module.exports = { isValidHttpUrl };
