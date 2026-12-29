// Analytics for the signed-in student. Read-only: loads real data and hands it to the pure engine.
// The student comes from the login token (req.user); nothing is stored or cached.
const Resume = require('../models/Resume');
const Internship = require('../models/Internship');
const Application = require('../models/Application');
const { LIST_FIELDS } = require('./internshipQueryService');
const { rankInternships } = require('./recommendationEngine');
const engine = require('./analyticsEngine');

const MAX_CANDIDATES = 5000;
const MAX_APPLICATIONS = 2000;

const defaultDeps = {
  loadActiveResume: (userId) => Resume.findOne({ user: userId, isActive: true }),
  loadActiveInternships: () => Internship.find({ status: 'ACTIVE' }).select(LIST_FIELDS).limit(MAX_CANDIDATES).lean(),
  loadApplications: (userId) => Application.find({ user: userId }).select('status appliedAt history').limit(MAX_APPLICATIONS).lean(),
};

async function getAnalytics(userId, now = new Date(), deps = defaultDeps) {
  const [resume, internships, applications] = await Promise.all([deps.loadActiveResume(userId), deps.loadActiveInternships(), deps.loadApplications(userId)]);
  const counts = engine.statusCounts(applications);
  const skills = resume ? resume.skills || [] : [];
  const recommendations = resume ? engine.recommendationSummary(rankInternships(skills, internships)) : null;

  return {
    hasResume: Boolean(resume),
    summary: {
      available: internships.length,
      recommended: recommendations ? recommendations.recommended : null, // null = cannot tell without a resume
      saved: counts.SAVED,
      applied: applications.length - counts.SAVED,
      counts,
    },
    statusDistribution: Object.entries(counts).map(([status, count]) => ({ status, count })),
    monthlyActivity: engine.monthlyActivity(applications, now),
    demandedSkills: engine.topDemand(internships),
    skillDistribution: engine.skillDistribution(skills),
    matchDistribution: recommendations ? recommendations.distribution : null,
    recommendedThreshold: engine.RECOMMENDED_MIN_MATCH,
  };
}

module.exports = { getAnalytics };
