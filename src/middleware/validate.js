// validate — runs a Zod schema against the request body.
//
// On success, req.body is REPLACED with the parsed output. That is what
// applies trimming, lowercasing, and unknown-key stripping (e.g. a client
// sending { role: 'admin' } never reaches the controller with it).
// On failure, a 400 with FIELD-LEVEL details is forwarded — one entry per
// bad field — so clients (and Postman) see exactly what to fix.
const { BadRequestError } = require('../utils/errors');

function validate(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join('.') || 'body',
        message: issue.message,
      }));
      return next(new BadRequestError('Validation failed', details));
    }
    req.body = result.data;
    return next();
  };
}

module.exports = validate;
