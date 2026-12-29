// Creating, reading and managing notifications, plus the smart alerts for newly synchronized internships.
// Two promises: (1) the same event never produces two notifications (unique user + dedupeKey),
// (2) creating a notification never breaks the action that caused it (notify() swallows and logs errors).
const mongoose = require('mongoose');
const env = require('../config/env');
const Notification = require('../models/Notification');
const NotificationSettings = require('../models/NotificationSettings');
const Resume = require('../models/Resume');
const Internship = require('../models/Internship');
const ApiError = require('../utils/ApiError');
const { TYPES, TYPE_KEYS } = require('../utils/notificationTypes');
const { scoreInternship } = require('./recommendationEngine');

const MAX_RESUMES_PER_RUN = 20000;

// ---------- preferences ----------

async function getSettings(userId) {
  const row = await NotificationSettings.findOne({ user: userId }).lean();
  return { disabled: new Set(row?.disabledTypes || []), matchThreshold: row?.matchThreshold ?? null };
}

async function getPreferences(userId) {
  const s = await getSettings(userId);
  return {
    types: TYPE_KEYS.map((type) => ({ type, label: TYPES[type], enabled: !s.disabled.has(type) })),
    matchThreshold: s.matchThreshold ?? env.alerts.matchThreshold,
    defaultMatchThreshold: env.alerts.matchThreshold,
    highMatchThreshold: env.alerts.highMatchThreshold,
  };
}

// enabled: { TYPE: true|false } (unknown keys are ignored); matchThreshold: 25..100 or null for the default
async function updatePreferences(userId, { enabled, matchThreshold }) {
  const current = await getSettings(userId);
  const disabled = new Set(current.disabled);
  Object.entries(enabled || {}).forEach(([type, on]) => {
    if (!TYPE_KEYS.includes(type)) return;
    if (on) disabled.delete(type); else disabled.add(type);
  });
  const set = { disabledTypes: [...disabled] };
  if (matchThreshold !== undefined) set.matchThreshold = matchThreshold;
  await NotificationSettings.findOneAndUpdate({ user: userId }, { $set: set }, { upsert: true, new: true, setDefaultsOnInsert: true });
  return getPreferences(userId);
}

// ---------- creating ----------

const clip = (v, n) => String(v ?? '').slice(0, n);

// Returns the new notification, or null when it was skipped (type turned off, or already created before).
// NEVER throws: a failed notification must not fail a status change, an upload or a sync.
async function notify(userId, { type, title, message = '', link = '', dedupeKey, meta }) {
  try {
    if (!TYPE_KEYS.includes(type)) throw new Error(`unknown notification type ${type}`);
    if ((await getSettings(userId)).disabled.has(type)) return null;
    return await Notification.create({ user: userId, type, title: clip(title, 140), message: clip(message, 400), link: link.startsWith('/') ? link : '', dedupeKey, ...(meta ? { meta } : {}) });
  } catch (err) {
    if (err.code === 11000) return null; // duplicate: this event was already notified
    console.error(`[notify:${type}] ${err.message}`);
    return null;
  }
}

// ---------- smart alerts for newly synchronized internships ----------

// For every student with an active resume, score each NEW internship (same engine as Recommended) and notify
// when it reaches their threshold. HIGH_MATCH replaces NEW_MATCH at the high threshold. One alert per student and
// internship (dedupeKey), at most ALERT_MAX_PER_RUN per student, best matches first.
async function notifyNewInternships(insertedIds, deps = {}) {
  const load = {
    internships: (ids) => Internship.find({ _id: { $in: ids }, status: 'ACTIVE' }).select('title company skills').lean(),
    resumes: () => Resume.find({ isActive: true }).select('user skills').limit(MAX_RESUMES_PER_RUN).lean(),
    settings: (userIds) => NotificationSettings.find({ user: { $in: userIds } }).lean(),
    insert: (docs) => Notification.insertMany(docs, { ordered: false }),
    ...deps,
  };
  if (!insertedIds?.length) return { students: 0, created: 0 };

  const internships = await load.internships(insertedIds);
  if (!internships.length) return { students: 0, created: 0 };
  const resumes = await load.resumes();
  const settingsByUser = new Map((await load.settings(resumes.map((r) => r.user))).map((s) => [String(s.user), s]));
  const { highMatchThreshold, maxPerRun } = env.alerts;

  const docs = [];
  for (const resume of resumes) {
    const s = settingsByUser.get(String(resume.user));
    const disabled = new Set(s?.disabledTypes || []);
    const threshold = s?.matchThreshold ?? env.alerts.matchThreshold;
    const candidates = [];
    for (const item of internships) {
      const { hasRequirements, percent } = scoreInternship(resume.skills, item);
      if (!hasRequirements || percent < threshold) continue; // unknown fit never alerts
      const wanted = percent >= highMatchThreshold ? ['HIGH_MATCH', 'NEW_MATCH'] : ['NEW_MATCH'];
      const type = wanted.find((t) => !disabled.has(t)); // high-match turned off but new-match on -> still tell them
      if (type) candidates.push({ item, percent, type });
    }
    candidates.sort((a, b) => b.percent - a.percent).slice(0, maxPerRun).forEach(({ item, percent, type }) => {
      docs.push({
        user: resume.user, type,
        title: `${type === 'HIGH_MATCH' ? 'High match' : 'New match'}: ${clip(item.title, 90)}`,
        message: `${percent}% match at ${clip(item.company, 80)}`,
        link: `/internships/${item._id}`,
        dedupeKey: `match:${item._id}`,
      });
    });
  }
  if (!docs.length) return { students: resumes.length, created: 0 };

  let created = docs.length;
  try {
    await load.insert(docs);
  } catch (err) {
    // duplicates (E11000) are expected when a run is repeated; count what really went in
    if (!err.writeErrors && err.code !== 11000) throw err;
    created = err.insertedDocs?.length ?? docs.length - (err.writeErrors?.length || 0);
  }
  return { students: resumes.length, created };
}

// ---------- reading and managing (always scoped to the logged-in student) ----------

async function list(userId, query = {}) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(query.limit) || 20));
  const filter = { user: userId, ...(query.unread === 'true' ? { readAt: null } : {}) };
  const [items, total, unreadCount] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Notification.countDocuments(filter),
    Notification.countDocuments({ user: userId, readAt: null }),
  ]);
  return { items, total, unreadCount, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
}

const unreadCount = async (userId) => ({ unreadCount: await Notification.countDocuments({ user: userId, readAt: null }) });

function assertId(id) { if (!mongoose.isValidObjectId(id)) throw new ApiError(400, 'Invalid notification id'); }

async function markRead(userId, id) {
  assertId(id);
  const doc = await Notification.findOneAndUpdate({ _id: id, user: userId }, { $set: { readAt: new Date() } }, { new: true }); // owner is part of the query
  if (!doc) throw new ApiError(404, 'Notification not found');
  return doc;
}

async function markAllRead(userId) {
  const res = await Notification.updateMany({ user: userId, readAt: null }, { $set: { readAt: new Date() } });
  return { updated: res.modifiedCount ?? res.nModified ?? 0 };
}

async function remove(userId, id) {
  assertId(id);
  const res = await Notification.deleteOne({ _id: id, user: userId });
  if (!res.deletedCount) throw new ApiError(404, 'Notification not found');
  return { id };
}

async function removeAll(userId) {
  const res = await Notification.deleteMany({ user: userId });
  return { deleted: res.deletedCount || 0 };
}

module.exports = { notify, notifyNewInternships, getPreferences, updatePreferences, list, unreadCount, markRead, markAllRead, remove, removeAll };
