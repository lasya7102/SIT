// Pure analytics maths (no database). Every number is computed from the arrays it is given.
const { ALL_STATUSES, SAVED } = require('../utils/applicationStatus');
const { countDemand } = require('./skillAnalysis');
const { groupByCategory, CATEGORIES } = require('../utils/skills');
const { matchDistribution } = require('./recommendationEngine');

const RECOMMENDED_MIN_MATCH = 50; // "recommended" = the listing states requirements and at least half are covered
const MONTHS = 6;

// { SAVED: n, APPLIED: n, ... } with every status present (zero when none)
function statusCounts(applications) {
  const counts = Object.fromEntries(ALL_STATUSES.map((s) => [s, 0]));
  for (const a of applications) if (counts[a.status] !== undefined) counts[a.status] += 1;
  return counts;
}

// Last `months` calendar months (UTC), oldest first, always including the current one.
//   applications = applications whose appliedAt falls in the month (saving a listing is not applying)
//   updates      = status changes recorded in the history that month (the first history entry is not a change)
function monthlyActivity(applications, now = new Date(), months = MONTHS) {
  const buckets = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    buckets.push({ key: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`, label: d.toLocaleString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' }), applications: 0, updates: 0 });
  }
  const byKey = new Map(buckets.map((b) => [b.key, b]));
  const keyOf = (date) => { const d = new Date(date); return Number.isNaN(d.getTime()) ? null : `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`; };
  for (const a of applications) {
    const appliedBucket = a.status !== SAVED && a.appliedAt ? byKey.get(keyOf(a.appliedAt)) : null;
    if (appliedBucket) appliedBucket.applications += 1;
    for (const h of a.history || []) {
      if (h.from === null || h.from === undefined) continue;
      const b = byKey.get(keyOf(h.at));
      if (b) b.updates += 1;
    }
  }
  return buckets;
}

// The student's own skills grouped by category, empty categories left out.
function skillDistribution(skills) {
  const groups = groupByCategory(skills || []);
  return CATEGORIES.map((category) => ({ category, count: groups[category].length, skills: groups[category] })).filter((c) => c.count > 0);
}

// ranked = [{ match: { percent, hasRequirements } }]
function recommendationSummary(ranked) {
  const recommended = ranked.filter((r) => r.match.hasRequirements && r.match.percent >= RECOMMENDED_MIN_MATCH).length;
  return { recommended, distribution: matchDistribution(ranked) };
}

function topDemand(internships, size = 10) {
  const d = countDemand(internships);
  return { withSkills: d.withSkills, lowSample: d.lowSample, skills: d.skills.slice(0, size) };
}

module.exports = { statusCounts, monthlyActivity, skillDistribution, recommendationSummary, topDemand, RECOMMENDED_MIN_MATCH, MONTHS };
