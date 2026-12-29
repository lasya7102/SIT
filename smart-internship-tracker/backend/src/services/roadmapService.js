// Creates and manages learning roadmaps.
// Division of labour: OUR CODE decides WHICH skills are missing and how much they are in demand (real counts).
// Gemini only writes the learning plan for exactly those skills. We validate the answer before saving it.
const mongoose = require('mongoose');
const Roadmap = require('../models/Roadmap');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const { analyzeGap } = require('./skillAnalysis');
const { resolveRole, internshipsForRole, currentSkills, progressOf, defaultDeps } = require('./skillAnalysisService');
const gemini = require('./geminiClient');
const User = require('../models/User');
const { notify } = require('./notificationService');
const { validateRoadmap } = require('./roadmapValidator');

const MAX_SKILLS_PER_ROADMAP = 6;
const MAX_ATTEMPTS = 2; // one retry when Gemini's answer cannot be used

// Degree and branch are typed by the student, so they are reduced to a short, plain label before they reach the
// prompt: letters, digits and a few separators only, 60 characters at most. Names, e-mails and links never get in.
function cleanProfileText(value) {
  const t = String(value || '').replace(/[^A-Za-z0-9 .,&()+/-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
  return /[A-Za-z]/.test(t) ? t : '';
}

// The prompt contains data from our own dictionary and database (skill names, counts, a fixed role label) plus the
// sanitized degree/branch above. Nothing copied from a listing or typed as free text is sent.
function buildPrompt({ roleLabel, existing, targets, internshipCount, profile = {} }) {
  const education = [cleanProfileText(profile.degree), cleanProfileText(profile.branch)].filter(Boolean).join(', ');
  return [
    'You are a practical mentor for a student looking for an internship in India.',
    education ? `The student is studying: ${education}. Pitch the plan at that level.` : null,
    `Target role: ${roleLabel}. The student's current skills: ${existing.length ? existing.join(', ') : 'none listed'}.`,
    `We analysed ${internshipCount} real internship listings. The student is missing these skills, with the number of listings that ask for each:`,
    ...targets.map((t) => `- ${t.skill}: ${t.count} listings`),
    '',
    'Write a learning roadmap that covers EXACTLY these skills, ordered as the best learning sequence (what to learn first comes first).',
    'Reply with ONLY a JSON object, no markdown, in this shape:',
    '{"summary": "one or two sentences",',
    ' "skills": [{"skill": "<name exactly as given above>", "why": "why it matters for this role", "topics": ["3 to 6 topics"], "exercises": ["2 to 4 practice exercises"], "project": "one small project idea", "weeks": <whole number of weeks for a beginner, 1 to 12>, "resources": [{"title": "name of a well known resource, no links", "type": "docs|course|book|video|practice"}]}]}',
    'Rules: use the skill names exactly as given; do not add other skills; do not include URLs; do not mention percentages or statistics.',
  ].filter((line) => line !== null).join('\n');
}

const defaultRoadmapDeps = {
  ...defaultDeps,
  generateText: (prompt) => gemini.generateText(prompt),
  loadProfile: async (userId) => (await User.findById(userId).select('degree branch').lean()) || {},
  findRoadmap: (userId, role) => Roadmap.findOne({ user: userId, role }),
  saveRoadmap: async (userId, role, data) => {
    const save = () => Roadmap.findOneAndUpdate({ user: userId, role }, { $set: data }, { upsert: true, new: true, setDefaultsOnInsert: true });
    try {
      return await save();
    } catch (err) {
      if (err.code !== 11000) throw err;
      return save(); // two generations raced to create the same (user, role) roadmap: the second one now updates it
    }
  },
};

const plain = (doc) => (doc && typeof doc.toObject === 'function' ? doc.toObject() : doc);

async function generateRoadmap(userId, roleKey, deps = defaultRoadmapDeps) {
  const role = resolveRole(roleKey);
  const { hasResume, skills } = await currentSkills(userId, deps);
  if (!hasResume) throw new ApiError(422, 'Upload your resume first so the roadmap can start from your current skills');

  const gap = analyzeGap(skills, await internshipsForRole(role, deps));
  if (gap.considered.length === 0) throw new ApiError(422, `No ${role.label} internships with listed skills yet, so there is nothing real to base a roadmap on`);
  if (gap.missing.length === 0) throw new ApiError(422, 'You already hold every skill these internships ask for most. Nothing to learn here');

  const targets = gap.missing.slice(0, MAX_SKILLS_PER_ROADMAP);
  const requested = targets.map((t) => t.skill);
  const profile = await Promise.resolve(deps.loadProfile ? deps.loadProfile(userId) : {}).catch(() => ({})); // personalization must never block generation
  const prompt = buildPrompt({ roleLabel: role.label, existing: gap.existing.map((e) => e.skill), targets, internshipCount: gap.withSkills, profile });

  let result = null;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS && !result?.ok; attempt += 1) {
    result = validateRoadmap(await deps.generateText(prompt), requested); // API failures throw and are NOT retried here
    if (!result.ok) console.error(`[roadmap] attempt ${attempt}/${MAX_ATTEMPTS} rejected: ${result.reason}`);
  }
  // Nothing is written to MongoDB unless the answer passed every check above.
  if (!result.ok) throw new gemini.GeminiError('AI_INVALID_ROADMAP', result.reason);

  const old = plain(await deps.findRoadmap(userId, role.key));
  const kept = (old?.completedSkills || []).filter((s) => requested.includes(s)); // keep progress that still applies
  const saved = await deps.saveRoadmap(userId, role.key, {
    summary: result.summary,
    items: result.items,
    totalWeeks: result.items.reduce((sum, i) => sum + i.weeks, 0),
    completedSkills: kept,
    basedOn: { existingSkills: gap.existing.map((e) => e.skill), missingSkills: requested, internshipCount: gap.withSkills },
    model: env.gemini.model,
    generatedAt: new Date(),
  });
  const output = withProgress(plain(saved));
  await notify(userId, {
    type: 'ROADMAP_UPDATE',
    title: `Your ${role.label} roadmap is ready`,
    message: `${output.items.length} skills to learn, about ${output.totalWeeks} weeks.`,
    link: role.key === 'ANY' ? '/skills' : `/skills?role=${role.key}`,
    dedupeKey: `roadmap:${saved._id}:${new Date(output.generatedAt).getTime()}`,
  });
  return output;
}

const withProgress = (roadmap) => (roadmap ? { ...roadmap, progress: progressOf(roadmap) } : null);

async function getRoadmap(userId, roleKey, deps = defaultRoadmapDeps) {
  const role = resolveRole(roleKey);
  return withProgress(plain(await deps.findRoadmap(userId, role.key)));
}

// Mark one roadmap skill done / not done. The roadmap must belong to the logged-in student.
async function setProgress(userId, roadmapId, skill, completed, deps = {}) {
  if (!mongoose.isValidObjectId(roadmapId)) throw new ApiError(400, 'Invalid roadmap id');
  const roadmap = await (deps.findOwned || ((u, id) => Roadmap.findOne({ _id: id, user: u })))(userId, roadmapId);
  if (!roadmap) throw new ApiError(404, 'Roadmap not found');
  const item = roadmap.items.find((i) => i.skill.toLowerCase() === String(skill).toLowerCase());
  if (!item) throw new ApiError(400, 'That skill is not part of this roadmap');
  const done = new Set(roadmap.completedSkills);
  if (completed) done.add(item.skill); else done.delete(item.skill);
  roadmap.completedSkills = [...done];
  await roadmap.save();
  return withProgress(plain(roadmap));
}

module.exports = { generateRoadmap, getRoadmap, setProgress, buildPrompt, MAX_SKILLS_PER_ROADMAP };
