const jwt = require('jsonwebtoken');
const env = require('../config/env');

const COOKIE_NAME = 'token';

// Token payload only contains the user id. Everything else is loaded from the DB.
function signToken(userId) {
  return jwt.sign({ sub: String(userId) }, env.jwtSecret, { expiresIn: env.jwtExpiresIn });
}

function verifyToken(token) {
  return jwt.verify(token, env.jwtSecret);
}

function cookieOptions() {
  return {
    httpOnly: true, // JavaScript in the browser cannot read this cookie (protects against XSS theft)
    secure: env.isProduction, // HTTPS only in production
    sameSite: env.isProduction ? 'none' : 'lax',
    maxAge: env.cookieMaxAgeDays * 24 * 60 * 60 * 1000,
    path: '/',
  };
}

function setAuthCookie(res, userId) {
  res.cookie(COOKIE_NAME, signToken(userId), cookieOptions());
}

function clearAuthCookie(res) {
  const { maxAge, ...options } = cookieOptions();
  res.clearCookie(COOKIE_NAME, options);
}

module.exports = { COOKIE_NAME, signToken, verifyToken, setAuthCookie, clearAuthCookie };
