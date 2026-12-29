const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const analysis = require('../services/skillAnalysisService');
const roadmaps = require('../services/roadmapService');

// The student is always req.user (login cookie). Role comes from the query/body and is checked against a fixed list.
const meta = asyncHandler(async (req, res) => sendSuccess(res, analysis.getMeta()));
const demand = asyncHandler(async (req, res) => sendSuccess(res, await analysis.getDemand(req.query.role)));
const gap = asyncHandler(async (req, res) => sendSuccess(res, await analysis.getGap(req.user._id, req.query.role)));
const overview = asyncHandler(async (req, res) => sendSuccess(res, await analysis.getOverview(req.user._id)));

const getRoadmap = asyncHandler(async (req, res) => sendSuccess(res, { roadmap: await roadmaps.getRoadmap(req.user._id, req.query.role) }));
const generate = asyncHandler(async (req, res) => sendSuccess(res, { roadmap: await roadmaps.generateRoadmap(req.user._id, req.body.role) }, 'Roadmap generated', 201));
const progress = asyncHandler(async (req, res) => sendSuccess(res, { roadmap: await roadmaps.setProgress(req.user._id, req.params.id, req.body.skill, req.body.completed) }, 'Progress saved'));

module.exports = { meta, demand, gap, overview, getRoadmap, generate, progress };
