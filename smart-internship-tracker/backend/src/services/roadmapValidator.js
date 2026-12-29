// Gemini output is untrusted text. Nothing from it is stored or shown until it passes these checks.
// We ask for specific skills; the answer must cover exactly those (extras are dropped, missing ones fail).
const { normalizeSkill } = require('../utils/skills');

const MAX_WEEKS = 12;
const str = (v, max) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');
const list = (v, maxItems, maxLen) => (Array.isArray(v) ? v.map((x) => str(x, maxLen)).filter(Boolean).slice(0, maxItems) : []);

// Models sometimes wrap JSON in ```json fences even when told not to.
function parseJson(text) {
  const cleaned = String(text).trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try { return JSON.parse(cleaned); } catch { return null; }
}

// Returns { ok: true, summary, items } or { ok: false, reason } (the reason is for logs and tests, not shown to students).
function validateRoadmap(text, requestedSkills) {
  const data = parseJson(text);
  if (!data || typeof data !== 'object' || !Array.isArray(data.skills)) return { ok: false, reason: 'not a JSON object with a skills array' };

  const wanted = new Map(requestedSkills.map((s) => [s.toLowerCase(), s]));
  const seen = new Set();
  const items = [];

  for (const raw of data.skills) {
    if (!raw || typeof raw !== 'object') continue;
    const name = normalizeSkill(str(raw.skill, 60)) || str(raw.skill, 60);
    const canonical = wanted.get(name.toLowerCase());
    if (!canonical || seen.has(canonical)) continue; // not something we asked for, or repeated
    const weeks = Number(raw.weeks);
    const item = {
      skill: canonical,
      why: str(raw.why, 400),
      topics: list(raw.topics, 8, 100),
      exercises: list(raw.exercises, 6, 200),
      project: str(raw.project, 300),
      weeks: Number.isFinite(weeks) && weeks > 0 ? Math.min(MAX_WEEKS, Math.max(1, Math.round(weeks))) : 0,
      // Titles only. We never accept URLs from the model: it can invent links that look real.
      resources: (Array.isArray(raw.resources) ? raw.resources : []).slice(0, 5)
        .map((r) => ({ title: str(typeof r === 'string' ? r : r?.title, 120), type: str(typeof r === 'object' ? r?.type : '', 30) }))
        .filter((r) => r.title && !/https?:\/\//i.test(r.title)),
    };
    if (!item.why || item.topics.length === 0 || item.exercises.length === 0 || !item.project || item.weeks === 0) return { ok: false, reason: `incomplete entry for ${canonical}` };
    seen.add(canonical);
    items.push(item);
  }

  const missing = requestedSkills.filter((s) => !seen.has(s));
  if (missing.length) return { ok: false, reason: `missing skills: ${missing.join(', ')}` };
  return { ok: true, summary: str(data.summary, 500), items }; // items keep the model's order = the learning sequence
}

module.exports = { validateRoadmap, parseJson, MAX_WEEKS };
