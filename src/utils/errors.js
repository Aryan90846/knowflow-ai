// Application errors with an HTTP status attached.
// Controllers throw `new ApiError(404, 'Document not found')` and the
// central error handler in app.js turns it into a JSON response.
// This keeps error formatting in exactly one place.
class ApiError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

// Named shortcuts so services read like English:
//   throw new UnauthorizedError('Invalid email or password')
// instead of remembering status codes everywhere. They are plain ApiError
// subclasses, so the central handler treats them identically.
class BadRequestError extends ApiError {
  constructor(message) {
    super(400, message);
  }
}

class UnauthorizedError extends ApiError {
  constructor(message) {
    super(401, message);
  }
}

class ForbiddenError extends ApiError {
  constructor(message) {
    super(403, message);
  }
}

class NotFoundError extends ApiError {
  constructor(message) {
    super(404, message);
  }
}

class ConflictError extends ApiError {
  constructor(message) {
    super(409, message);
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
