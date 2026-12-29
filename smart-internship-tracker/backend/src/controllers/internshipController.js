const Internship = require('../models/Internship');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const { listInternships, getMeta } = require('../services/internshipQueryService');

const list = asyncHandler(async (req, res) => sendSuccess(res, await listInternships(req.query)));
const meta = asyncHandler(async (req, res) => sendSuccess(res, await getMeta()));

const getOne = asyncHandler(async (req, res) => {
  // CastError (bad id format) becomes a 400 in errorHandler
  const internship = await Internship.findById(req.params.id).lean();
  if (!internship) throw new ApiError(404, 'Internship not found');
  sendSuccess(res, { internship });
});

module.exports = { list, meta, getOne };
