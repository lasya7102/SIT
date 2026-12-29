const ApiError = require('../utils/ApiError');

// Every query parameter in this app is a single plain string (?page=2&sort=recent).
// "?search=a&search=b" (array) or "?search[$ne]=x" (object) would reach code that calls string methods or builds
// MongoDB filters, so such requests are refused up front with a clear 400 instead of crashing or being interpreted.
function singleValueQuery(req, res, next) {
  for (const [key, value] of Object.entries(req.query)) {
    if (typeof value !== 'string') return next(new ApiError(400, `Query parameter "${key}" must be a single value`));
  }
  next();
}

module.exports = singleValueQuery;
