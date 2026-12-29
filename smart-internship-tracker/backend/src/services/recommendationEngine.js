// The recommendation engine. Pure functions only: no database, no network, no AI.
// The same student skills + the same internship ALWAYS give the same result, and every number can be
// checked by hand. (Gemini is never involved in these percentages.)
//
//   match %     = matched required skills / required skills x 100        (rounded to a whole number)
//   skill gap % = 100 - match %
//
// Example: student has Java, SQL, React, Node.js; the internship requires Java, Spring Boot, SQL, Docker, REST API.
//   matched = Java, SQL (2)   missing = Spring Boot, Docker, REST API (3)   match = 2/5 = 40%   gap = 60%
const { normalizeSkill } = require('../utils/skills');

// "Holding any of these skills also counts as holding the key skill."
// Kept tiny and explicit on purpose. Set it to {} to switch the idea off completely.
//   MySQL, PostgreSQL... are SQL databases    Next.js / React Native are built on React    TypeScript is JavaScript + types
const IMPLICATIONS = {
  SQL: ['MySQL', 'PostgreSQL', 'SQLite', 'Oracle'],
  React: ['Next.js', 'React Native'],
  JavaScript: ['TypeScript'],
};

const key = (skill) => skill.toLowerCase();

// Canonical names, no blanks, no duplicates (case-insensitive). Works on raw typed skills too.
function cleanSkills(list) {
  const seen = new Set();
  const out = [];
  for (const raw of list || []) {
    const skill = normalizeSkill(raw);
    if (!skill || seen.has(key(skill))) continue;
    seen.add(key(skill));
    out.push(skill);
  }
  return out;
}

// Does the student hold this skill, directly or through an implication? `haveSet` = lower-cased skill names.
// Shared with the skill-gap analysis (Phase 6) so both screens agree on what "has the skill" means.
function holdsSkill(haveSet, skill) {
  if (haveSet.has(key(skill))) return { has: true, via: null };
  const via = (IMPLICATIONS[skill] || []).find((s) => haveSet.has(key(s)));
  return via ? { has: true, via } : { has: false, via: null };
}

// How well does this student fit this internship?
function scoreInternship(studentSkills, internship) {
  const student = cleanSkills(studentSkills);
  const have = new Set(student.map(key));
  const required = cleanSkills(internship.skills);

  const matched = [];
  const missing = [];
  const matchedVia = {}; // required skill -> the skill the student has that counts for it (only when different)

  for (const skill of required) {
    const { has, via } = holdsSkill(have, skill);
    if (!has) { missing.push(skill); continue; }
    matched.push(skill);
    if (via) matchedVia[skill] = via;
  }

  // No known required skills: we cannot judge fit, so we say so instead of inventing 0% or 100%.
  if (required.length === 0) {
    return { hasRequirements: false, percent: null, gapPercent: null, requiredCount: 0, matched: [], missing: [], matchedVia: {} };
  }

  const percent = Math.round((matched.length / required.length) * 100);
  return { hasRequirements: true, percent, gapPercent: 100 - percent, requiredCount: required.length, matched, missing, matchedVia };
}

// ---- ranking / sorting ----
const time = (d) => (d ? new Date(d).getTime() : 0);

// Best match first. Ties: more matched skills, then newer posting, then company name (so the order is stable).
function compareByMatch(a, b) {
  if (a.match.hasRequirements !== b.match.hasRequirements) return a.match.hasRequirements ? -1 : 1; // unknown fit goes last
  return (
    (b.match.percent ?? -1) - (a.match.percent ?? -1) ||
    b.match.matched.length - a.match.matched.length ||
    time(b.postedAt) - time(a.postedAt) ||
    String(a.company).localeCompare(String(b.company))
  );
}

const COMPARATORS = {
  match: compareByMatch,
  recent: (a, b) => time(b.postedAt) - time(a.postedAt) || compareByMatch(a, b),
  stipendHigh: (a, b) => (b.stipendMax ?? -1) - (a.stipendMax ?? -1) || compareByMatch(a, b),
  stipendLow: (a, b) => (a.stipendMin ?? Infinity) - (b.stipendMin ?? Infinity) || compareByMatch(a, b),
  company: (a, b) => String(a.company).localeCompare(String(b.company)) || compareByMatch(a, b),
  deadline: (a, b) => (a.deadline ? time(a.deadline) : Infinity) - (b.deadline ? time(b.deadline) : Infinity) || compareByMatch(a, b),
};

// Attach a match to every internship and sort. Returns new objects; the input is not changed.
function rankInternships(studentSkills, internships, sort = 'match') {
  const compare = COMPARATORS[sort] || COMPARATORS.match;
  return internships.map((item) => ({ ...item, match: scoreInternship(studentSkills, item) })).sort(compare);
}

// How many internships fall in each match band (used for the filter chips now and analytics in Phase 8).
function matchDistribution(ranked) {
  const d = { '75-100': 0, '50-74': 0, '25-49': 0, '1-24': 0, '0': 0, unknown: 0 };
  for (const { match } of ranked) {
    if (!match.hasRequirements) d.unknown++;
    else if (match.percent >= 75) d['75-100']++;
    else if (match.percent >= 50) d['50-74']++;
    else if (match.percent >= 25) d['25-49']++;
    else if (match.percent >= 1) d['1-24']++;
    else d['0']++;
  }
  return d;
}

module.exports = { scoreInternship, rankInternships, matchDistribution, cleanSkills, holdsSkill, IMPLICATIONS, COMPARATORS };
