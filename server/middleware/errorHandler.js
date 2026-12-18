const { ZodError } = require('zod');
const AppError = require('../utils/AppError');
const logger = require('../utils/logger');

/**
 * Central Express error-handling middleware.
 * Enforces consistent API error format: { code, message, details }
 */
function errorHandler(err, req, res, _next) {
  const correlationId = req.correlationId || null;

  if (err instanceof ZodError) {
    return res.status(400).json({
      code: 'VALIDATION_ERROR',
      message: 'Request validation failed',
      details: err.errors.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    });
  }

  if (err instanceof AppError) {
    if (err.statusCode >= 500) {
      logger.error({ err: err.message, code: err.code, correlationId }, 'Operational server error');
    }
    return res.status(err.statusCode).json({
      code: err.code,
      message: err.message,
      details: err.details || null,
    });
  }

  // Mongoose duplicate key error
  if (err && err.code === 11000) {
    const fields = err.keyValue ? Object.keys(err.keyValue) : [];
    return res.status(409).json({
      code: 'DUPLICATE_RESOURCE',
      message: 'Resource already exists',
      details: { fields },
    });
  }

  // Mongoose cast / validation error
  if (err && (err.name === 'CastError' || err.name === 'ValidationError')) {
    return res.status(400).json({
      code: 'INVALID_INPUT',
      message: err.message,
      details: null,
    });
  }

  logger.error(
    {
      err: err?.message || 'Unknown error',
      stack: process.env.NODE_ENV === 'development' ? err?.stack : undefined,
      correlationId,
    },
    'Unhandled server error'
  );

  return res.status(500).json({
    code: 'INTERNAL_SERVER_ERROR',
    message: 'An unexpected error occurred',
    details: null,
  });
}

module.exports = errorHandler;
