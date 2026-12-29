const { rateLimit } = require('express-rate-limit');
const env = require('../config/env');

// One small factory so every limiter answers in the same JSON shape. Disabled under Jest (tests call the app
// hundreds of times from one address); the limiter itself is tested separately with skip=false.
const makeLimiter = ({ windowMs, limit, message, skip = env.isTest }) =>
  rateLimit({ windowMs, limit, skip: () => skip, standardHeaders: 'draft-7', legacyHeaders: false, message: { success: false, message } });

// whole API, per IP: generous for a student clicking around, a wall for scripts
const apiLimiter = makeLimiter({ windowMs: 15 * 60 * 1000, limit: env.rateLimit.apiMax, message: 'Too many requests, please slow down' });
// password guessing / account spam, per IP
const authLimiter = makeLimiter({ windowMs: 15 * 60 * 1000, limit: env.rateLimit.authMax, message: 'Too many attempts, try again later' });

module.exports = { makeLimiter, apiLimiter, authLimiter };
