// Application errors with an HTTP status attached.
// Controllers throw `new ApiError(404, 'Document not found')` and the
// central error handler in app.js turns it into a JSON response.
// This keeps error formatting in exactly one place.
// `details` is optional structured data — validation errors use it for
// field-level messages; the handler only includes it for non-500 errors.
class ApiError extends Error {
  constructor(statusCode, message, details) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
  }
}

// Named shortcuts so services read like English:
//   throw new UnauthorizedError('Invalid email or password')
// instead of remembering status codes everywhere. They are plain ApiError
// subclasses, so the central handler treats them identically.
class BadRequestError extends ApiError {
  constructor(message, details) {
    super(400, message, details);
  }
}

class UnauthorizedError extends ApiError {
  constructor(message, details) {
    super(401, message, details);
  }
}

class ForbiddenError extends ApiError {
  constructor(message, details) {
    super(403, message, details);
  }
}

class NotFoundError extends ApiError {
  constructor(message, details) {
    super(404, message, details);
  }
}

class ConflictError extends ApiError {
  constructor(message, details) {
    super(409, message, details);
  }
}

module.exports = {
  ApiError,
  BadRequestError,
  UnauthorizedError,
  ForbiddenError,
  NotFoundError,
  ConflictError,
};
