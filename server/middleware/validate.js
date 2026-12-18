const { ZodError } = require('zod');

/**
 * Validates req.body, req.query, and req.params against Zod schemas.
 * Replaces validated sections with parsed/coerced data.
 */
function validate(schemas) {
  return (req, _res, next) => {
    try {
      if (schemas.body) {
        req.body = schemas.body.parse(req.body);
      }
      if (schemas.query) {
        req.query = schemas.query.parse(req.query);
      }
      if (schemas.params) {
        req.params = schemas.params.parse(req.params);
      }
      next();
    } catch (err) {
      if (err instanceof ZodError) {
        return next(err);
      }
      return next(err);
    }
  };
}

module.exports = validate;
