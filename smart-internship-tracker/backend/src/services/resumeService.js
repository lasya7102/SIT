// Business logic for resumes. Every function takes the user id from the authenticated request
// and filters by it, so a student can never read or change another student's resume.
const fs = require('fs/promises');
const path = require('path');
const mongoose = require('mongoose');
const env = require('../config/env');
const Resume = require('../models/Resume');
const { notify } = require('./notificationService');
const ApiError = require('../utils/ApiError');
const { parseResumePdf } = require('./resumeParser');
const { normalizeSkill, groupByCategory } = require('../utils/skills');

const MAX_SKILLS = 100;
const MAX_SKILL_LENGTH = 40;

// ---------- helpers ----------
const filePathOf = (resume) => path.join(env.resume.uploadDir, String(resume.user), resume.storedName);
const removeFile = (resume) => fs.unlink(filePathOf(resume)).catch(() => {}); // already gone is fine

function summary(r) {
  return {
    _id: r._id,
    originalName: r.originalName,
    size: r.size,
    uploadedAt: r.createdAt,
    isActive: r.isActive,
    skillCount: r.skills.length,
    manuallyEdited: r.manuallyEdited,
  };
}

function detail(r) {
  return {
    ...summary(r),
    skills: r.skills,
    extractedSkills: r.extractedSkills,
    skillGroups: groupByCategory(r.skills),
    education: r.education,
    textLength: r.textLength,
  };
}

// Trim, canonicalize ("reactjs" -> "React"), drop blanks and duplicates (case-insensitive), validate sizes.
function cleanSkillList(input) {
  if (!Array.isArray(input)) throw new ApiError(400, 'skills must be a list');
  const out = [];
  const seen = new Set();
  for (const item of input) {
    if (typeof item !== 'string') throw new ApiError(400, 'Every skill must be text');
    const skill = normalizeSkill(item.replace(/[\u0000-\u001f<>]/g, ''));
    if (!skill) continue;
    if (skill.length > MAX_SKILL_LENGTH) throw new ApiError(400, `Skill names can be at most ${MAX_SKILL_LENGTH} characters`);
    const key = skill.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(skill);
  }
  if (out.length > MAX_SKILLS) throw new ApiError(400, `You can keep at most ${MAX_SKILLS} skills`);
  return out.sort((a, b) => a.localeCompare(b));
}

// Magic-number check: a real PDF starts with "%PDF-" whatever its file name or declared type says.
function looksLikePdf(buffer) {
  return buffer.length > 5 && buffer.subarray(0, 5).toString('latin1') === '%PDF-';
}

// Keep only the newest `maxHistory` inactive resumes per student.
async function pruneHistory(userId) {
  const old = await Resume.find({ user: userId, isActive: false }).sort({ createdAt: -1 });
  for (const r of old.slice(env.resume.maxHistory)) {
    await Resume.deleteOne({ _id: r._id, user: userId });
    await removeFile(r);
  }
}

// ---------- use cases ----------

// Upload: parse FIRST; only if parsing works do we touch the student's data.
// A failed upload therefore never removes the existing active resume.
async function uploadResume(userId, file) {
  if (!file) throw new ApiError(400, 'Please choose a PDF file to upload (form field "resume").');
  const savedPath = file.path;
  try {
    const buffer = await fs.readFile(savedPath);
    if (!looksLikePdf(buffer)) throw new ApiError(400, 'This file is not a real PDF.');
    const parsed = await parseResumePdf(buffer);

    // replace the active resume: deactivate the old one, create the new active one
    const previous = await Resume.findOne({ user: userId, isActive: true });
    if (previous) await Resume.updateMany({ user: userId, isActive: true }, { $set: { isActive: false } });
    let created;
    try {
      created = await Resume.create({
        user: userId,
        originalName: path.basename(file.originalname || 'resume.pdf').slice(0, 150),
        storedName: path.basename(savedPath),
        size: file.size,
        isActive: true,
        extractedSkills: parsed.skills, // from THIS resume only; old skills are never carried over
        skills: parsed.skills,
        manuallyEdited: false,
        education: parsed.education,
        textLength: parsed.text.length,
        text: parsed.text,
      });
    } catch (err) {
      if (previous) await Resume.updateMany({ _id: previous._id, user: userId }, { $set: { isActive: true } }); // undo
      throw err;
    }
    await pruneHistory(userId);
    await notify(userId, {
      type: 'RESUME_ANALYZED',
      title: 'Resume analysis completed',
      message: parsed.skills.length ? `We found ${parsed.skills.length} skills in ${path.basename(file.originalname || 'your resume')}. Check them on your profile.` : 'No known skills were found. Add yours by hand on the Dashboard.',
      link: '/profile',
      dedupeKey: `resume:${created._id}`,
    });
    return detail(created);
  } catch (err) {
    await fs.unlink(savedPath).catch(() => {}); // never leave an unused upload on disk
    throw err;
  }
}

async function listResumes(userId) {
  const all = await Resume.find({ user: userId }).sort({ createdAt: -1 });
  const active = all.find((r) => r.isActive);
  return { active: active ? detail(active) : null, history: all.filter((r) => !r.isActive).map(summary) };
}

async function getOwned(userId, id) {
  if (!mongoose.isValidObjectId(id)) throw new ApiError(400, 'Invalid resume id');
  const resume = await Resume.findOne({ _id: id, user: userId });
  if (!resume) throw new ApiError(404, 'Resume not found'); // same answer for "does not exist" and "belongs to someone else"
  return resume;
}

async function getActive(userId) {
  const active = await Resume.findOne({ user: userId, isActive: true });
  if (!active) throw new ApiError(404, 'You have no active resume. Upload one first.');
  return active;
}

async function updateActiveSkills(userId, skills) {
  const active = await getActive(userId);
  active.skills = cleanSkillList(skills);
  active.manuallyEdited = true;
  await active.save();
  return detail(active);
}

async function resetActiveSkills(userId) {
  const active = await getActive(userId);
  active.skills = [...active.extractedSkills];
  active.manuallyEdited = false;
  await active.save();
  return detail(active);
}

async function activateResume(userId, id) {
  const target = await getOwned(userId, id);
  if (target.isActive) return detail(target);
  await Resume.updateMany({ user: userId, isActive: true }, { $set: { isActive: false } });
  target.isActive = true;
  await target.save();
  return detail(target);
}

async function deleteResume(userId, id) {
  const target = await getOwned(userId, id);
  await Resume.deleteOne({ _id: target._id, user: userId });
  await removeFile(target);
}

// Returns what the controller needs to stream the file.
async function getFileForDownload(userId, id) {
  const resume = await getOwned(userId, id);
  const filePath = filePathOf(resume);
  try {
    await fs.access(filePath);
  } catch {
    throw new ApiError(404, 'The file for this resume is no longer on the server.');
  }
  return { filePath, name: resume.originalName };
}

module.exports = { uploadResume, listResumes, updateActiveSkills, resetActiveSkills, activateResume, deleteResume, getFileForDownload, cleanSkillList, looksLikePdf };
