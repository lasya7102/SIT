const env = require('../config/env');

function notFound(req, res, next) {
  res.status(404).json({ success: false, message: `Route not found: ${req.method} ${req.originalUrl}` });
}

// Central error handler: every error in the app ends up here.
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  let status = err.statusCode || 500;
  let message = err.message || 'Something went wrong';
  let details = err.details;

  if (err.name === 'ValidationError' && err.errors) {
    // Mongoose schema validation error
    status = 400;
    message = 'Validation failed';
    details = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
  } else if (err.name === 'CastError') {
    status = 400;
    message = `Invalid value for ${err.path}`;
  } else if (err.code === 11000) {
    status = 409;
    message = 'A record with this value already exists';
  } else if (err.name === 'MulterError') {
    status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    message = err.code === 'LIMIT_FILE_SIZE' ? `File is too large. The maximum size is ${env.resume.maxSizeMb} MB.`
      : err.code === 'LIMIT_UNEXPECTED_FILE' ? 'Unexpected file field. Upload the PDF in the "resume" field.' : 'Upload failed';
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'Request body is not valid JSON';
  }

  if (status >= 500) {
    console.error(err);
    if (env.isProduction) message = 'Internal server error';
  }

  const body = { success: false, message };
  if (details) body.details = details;
  if (err.isOperational && typeof err.code === 'string') body.code = err.code; // e.g. AI_QUOTA_EXCEEDED
  res.status(status).json(body);
}

module.exports = { notFound, errorHandler };
