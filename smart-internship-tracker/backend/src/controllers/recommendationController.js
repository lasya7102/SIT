const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const service = require('../services/recommendationService');

// The student is always req.user (from the login cookie); no user id is accepted from the client.
const list = asyncHandler(async (req, res) => sendSuccess(res, await service.getRecommendations(req.user._id, req.query)));
const forInternship = asyncHandler(async (req, res) => sendSuccess(res, await service.getMatchForInternship(req.user._id, req.params.id)));

module.exports = { list, forInternship };
