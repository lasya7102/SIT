// Connects the pure engine to the database: loads the student's active-resume skills and the matching
// internships, scores them and returns one page. Nothing is cached or stored: every request recomputes, so
// a new resume, an edited skill list or a synced internship is reflected immediately.
const mongoose = require('mongoose');
const Resume = require('../models/Resume');
const Internship = require('../models/Internship');
const ApiError = require('../utils/ApiError');
const { buildFilter, LIST_FIELDS } = require('./internshipQueryService');
const { scoreInternship, rankInternships, matchDistribution } = require('./recommendationEngine');

const MAX_CANDIDATES = 5000; // safety cap on how many internships are scored in memory per request
const num = (v) => (v === undefined || v === '' || Number.isNaN(Number(v)) ? null : Number(v));

const defaultDeps = {
  loadActiveResume: (userId) => Resume.findOne({ user: userId, isActive: true }),
  loadInternships: (filter) => Internship.find(filter).select(LIST_FIELDS).limit(MAX_CANDIDATES).lean(),
  loadInternship: (id) => Internship.findById(id).lean(),
};

const emptyPage = (page, limit) => ({ items: [], total: 0, page, limit, totalPages: 1, distribution: matchDistribution([]) });

// Ranked list for the Recommended page and dashboard.
async function getRecommendations(userId, query = {}, deps = defaultDeps) {
  const page = Math.max(1, num(query.page) || 1);
  const limit = Math.min(50, Math.max(1, num(query.limit) || 12));

  const resume = await deps.loadActiveResume(userId);
  if (!resume) return { hasResume: false, skillCount: 0, ...emptyPage(page, limit) };

  const candidates = await deps.loadInternships(buildFilter(query));
  const ranked = rankInternships(resume.skills, candidates, query.sort);

  // distribution is computed BEFORE the match-threshold filter, so the filter chips can show their counts
  const distribution = matchDistribution(ranked);
  const minMatch = num(query.minMatch);
  const visible = minMatch === null || minMatch <= 0 ? ranked : ranked.filter((r) => r.match.hasRequirements && r.match.percent >= minMatch);

  const total = visible.length;
  const items = visible.slice((page - 1) * limit, page * limit);
  return { hasResume: true, skillCount: resume.skills.length, items, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)), distribution };
}

// Match for ONE internship (detail page).
async function getMatchForInternship(userId, internshipId, deps = defaultDeps) {
  if (!mongoose.isValidObjectId(internshipId)) throw new ApiError(400, 'Invalid internship id');
  const internship = await deps.loadInternship(internshipId);
  if (!internship) throw new ApiError(404, 'Internship not found');
  const resume = await deps.loadActiveResume(userId);
  if (!resume) return { hasResume: false, match: null };
  return { hasResume: true, match: scoreInternship(resume.skills, internship) };
}

module.exports = { getRecommendations, getMatchForInternship };
