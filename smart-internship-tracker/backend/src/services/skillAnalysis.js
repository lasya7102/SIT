// Pure functions for market demand and role skill gaps. No database, no AI: every number is a count you can verify.
const { cleanSkills, holdsSkill } = require('./recommendationEngine');

const TOP_SKILLS_CONSIDERED = 15; // skills used for coverage
const PRIORITY_COUNT = 5; // how many missing skills are flagged as priority
const LOW_SAMPLE = 5; // fewer internships with known skills than this -> warn that the numbers are thin

// How many internships require each skill. An internship counts a skill once.
// percent = share of the internships that LIST skills (listings with no detected skills cannot say anything either way).
function countDemand(internships) {
  const counts = new Map();
  let withSkills = 0;
  for (const item of internships) {
    const skills = cleanSkills(item.skills);
    if (skills.length === 0) continue;
    withSkills += 1;
    skills.forEach((s) => counts.set(s, (counts.get(s) || 0) + 1));
  }
  const skills = [...counts.entries()]
    .map(([skill, count]) => ({ skill, count, percent: Math.round((count / withSkills) * 100) }))
    .sort((a, b) => b.count - a.count || a.skill.localeCompare(b.skill));
  return { totalInternships: internships.length, withSkills, lowSample: withSkills < LOW_SAMPLE, skills };
}

// Student skills vs what the matching internships actually ask for.
//   coverage % = demanded skills the student holds / demanded skills considered (top N by demand)
//   priority   = the most demanded skills the student is missing
function analyzeGap(studentSkills, internships, { top = TOP_SKILLS_CONSIDERED, priorityCount = PRIORITY_COUNT } = {}) {
  const demand = countDemand(internships);
  const have = new Set(cleanSkills(studentSkills).map((s) => s.toLowerCase()));
  const considered = demand.skills.slice(0, top).map((d) => {
    const { has, via } = holdsSkill(have, d.skill);
    return { ...d, have: has, via };
  });
  const existing = considered.filter((d) => d.have);
  const missing = considered.filter((d) => !d.have);
  return {
    totalInternships: demand.totalInternships,
    withSkills: demand.withSkills,
    lowSample: demand.lowSample,
    considered,
    existing,
    missing,
    coverage: considered.length ? Math.round((existing.length / considered.length) * 100) : null, // null = nothing to compare
    priority: missing.slice(0, priorityCount).map((d) => d.skill),
  };
}

module.exports = { countDemand, analyzeGap, TOP_SKILLS_CONSIDERED, PRIORITY_COUNT, LOW_SAMPLE };
