const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const service = require('../services/analyticsService');

const get = asyncHandler(async (req, res) => sendSuccess(res, await service.getAnalytics(req.user._id)));

module.exports = { get };
