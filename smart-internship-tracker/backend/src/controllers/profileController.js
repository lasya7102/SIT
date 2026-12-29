const User = require('../models/User');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');

// Only these fields may be changed through the profile endpoint.
// Email, password and role are deliberately NOT here.
const EDITABLE_FIELDS = [
  'name', 'phone', 'college', 'degree', 'branch', 'graduationYear', 'cgpa',
  'targetRoles', 'preferredLocations', 'workMode', 'minStipend',
];

const getProfile = asyncHandler(async (req, res) => {
  sendSuccess(res, { user: req.user });
});

const updateProfile = asyncHandler(async (req, res) => {
  const updates = {};
  for (const field of EDITABLE_FIELDS) {
    if (req.body[field] !== undefined) updates[field] = req.body[field];
  }

  // The id comes from the token (req.user), never from the request.
  const user = await User.findByIdAndUpdate(req.user._id, updates, { new: true, runValidators: true });
  sendSuccess(res, { user }, 'Profile updated');
});

module.exports = { getProfile, updateProfile, EDITABLE_FIELDS };
