// Connects the pure skill analysis to the database. Read-only; every request recomputes from real data.
const Resume = require('../models/Resume');
const Internship = require('../models/Internship');
const Roadmap = require('../models/Roadmap');
const ApiError = require('../utils/ApiError');
const { getRole, titleMatchesRole, publicRoles } = require('../utils/roles');
const { countDemand, analyzeGap } = require('./skillAnalysis');
const { isConfigured } = require('./geminiClient');

const MAX_CANDIDATES = 5000;
const DEMAND_LIST_SIZE = 20;

const defaultDeps = {
  loadActiveResume: (userId) => Resume.findOne({ user: userId, isActive: true }),
  // "active internships" = status ACTIVE (expired, stale and closed listings do not count as demand)
  loadActiveInternships: () => Internship.find({ status: 'ACTIVE' }).select('title skills').limit(MAX_CANDIDATES).lean(),
  loadLatestRoadmap: (userId) => Roadmap.findOne({ user: userId }).sort({ generatedAt: -1 }).lean(),
};

function resolveRole(key) {
  const role = getRole(key);
  if (!role) throw new ApiError(400, 'Unknown role. Choose one from the list');
  return role;
}

async function internshipsForRole(role, deps) {
  const all = await deps.loadActiveInternships();
  return all.filter((i) => titleMatchesRole(i.title, role));
}

async function getDemand(roleKey, deps = defaultDeps) {
  const role = resolveRole(roleKey);
  const demand = countDemand(await internshipsForRole(role, deps));
  return { role: { key: role.key, label: role.label }, ...demand, skills: demand.skills.slice(0, DEMAND_LIST_SIZE) };
}

async function currentSkills(userId, deps) {
  const resume = await deps.loadActiveResume(userId);
  return resume ? { hasResume: true, skills: resume.skills || [] } : { hasResume: false, skills: [] };
}

async function getGap(userId, roleKey, deps = defaultDeps) {
  const role = resolveRole(roleKey);
  const { hasResume, skills } = await currentSkills(userId, deps);
  const gap = analyzeGap(skills, await internshipsForRole(role, deps));
  return { role: { key: role.key, label: role.label }, hasResume, skillCount: skills.length, ...gap };
}

const progressOf = (roadmap) => {
  const total = roadmap.items.length;
  const done = roadmap.items.filter((i) => roadmap.completedSkills.includes(i.skill)).length;
  return { total, completed: done, percent: total ? Math.round((done / total) * 100) : 0 };
};

// Dashboard card: coverage, most demanded missing skills and roadmap progress, for the role of the latest roadmap
// (or all internships when the student has not made one).
async function getOverview(userId, deps = defaultDeps) {
  const latest = await deps.loadLatestRoadmap(userId);
  const role = getRole(latest?.role) || getRole('ANY');
  const { hasResume, skills } = await currentSkills(userId, deps);
  const gap = analyzeGap(skills, await internshipsForRole(role, deps));
  return {
    role: { key: role.key, label: role.label },
    hasResume,
    internshipCount: gap.totalInternships,
    withSkills: gap.withSkills,
    coverage: hasResume ? gap.coverage : null,
    topMissing: hasResume ? gap.missing.slice(0, 5).map(({ skill, count }) => ({ skill, count })) : [],
    suggested: hasResume ? gap.priority : [],
    roadmap: latest ? progressOf(latest) : null,
  };
}

const getMeta = () => ({ roles: publicRoles(), aiConfigured: isConfigured() });

module.exports = { getDemand, getGap, getOverview, getMeta, resolveRole, internshipsForRole, currentSkills, progressOf, defaultDeps, MAX_CANDIDATES };
