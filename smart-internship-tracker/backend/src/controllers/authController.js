const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const { setAuthCookie, clearAuthCookie } = require('../utils/token');
const authService = require('../services/authService');

const register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;
  const user = await authService.registerUser({ name, email, password });
  setAuthCookie(res, user._id);
  sendSuccess(res, { user }, 'Registration successful', 201);
});

const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const user = await authService.loginUser({ email, password });
  setAuthCookie(res, user._id);
  sendSuccess(res, { user }, 'Login successful');
});

const logout = asyncHandler(async (req, res) => {
  clearAuthCookie(res);
  sendSuccess(res, null, 'Logged out');
});

// req.user was loaded by the protect middleware from the verified token.
const me = asyncHandler(async (req, res) => {
  sendSuccess(res, { user: req.user });
});

const changePassword = asyncHandler(async (req, res) => {
  await authService.changeUserPassword(req.user._id, req.body.currentPassword, req.body.newPassword);
  sendSuccess(res, null, 'Password changed successfully');
});

module.exports = { register, login, logout, me, changePassword };
