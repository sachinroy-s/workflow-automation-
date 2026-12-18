const { v4: uuidv4 } = require('uuid');

/**
 * Attaches a correlation ID to every incoming request and response header
 * so logs and API error responses can be traced end-to-end.
 */
function correlationIdMiddleware(req, res, next) {
  const incomingId = req.headers['x-correlation-id'];
  const correlationId =
    typeof incomingId === 'string' && incomingId.trim().length > 0
      ? incomingId.trim()
      : uuidv4();

  req.correlationId = correlationId;
  res.setHeader('x-correlation-id', correlationId);
  next();
}

module.exports = correlationIdMiddleware;
