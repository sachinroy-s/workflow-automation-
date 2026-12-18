/**
 * Recursively strips MongoDB operator keys (starting with '$') and prototype-pollution keys
 * from req.body and req.query to prevent NoSQL operator injection.
 */
function stripDangerousKeys(obj) {
  if (Array.isArray(obj)) {
    return obj.map(stripDangerousKeys);
  }
  if (obj && typeof obj === 'object') {
    const clean = {};
    for (const [key, val] of Object.entries(obj)) {
      if (key.startsWith('$') || key === '__proto__' || key === 'constructor' || key === 'prototype') {
        continue;
      }
      clean[key] = stripDangerousKeys(val);
    }
    return clean;
  }
  return obj;
}

function sanitizeInputMiddleware(req, _res, next) {
  if (req.body && typeof req.body === 'object') {
    req.body = stripDangerousKeys(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    req.query = stripDangerousKeys(req.query);
  }
  next();
}

module.exports = { sanitizeInputMiddleware, stripDangerousKeys };
