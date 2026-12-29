// An error that carries an HTTP status code. Thrown anywhere, handled in errorHandler.
// `code` (optional) is a short machine-readable name such as AI_QUOTA_EXCEEDED that the frontend can switch on.
class ApiError extends Error {
  constructor(statusCode, message, details, code) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
    this.code = code;
    this.isOperational = true;
  }
}

module.exports = ApiError;
