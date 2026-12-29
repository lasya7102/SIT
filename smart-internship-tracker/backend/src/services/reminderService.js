// Student reminders (CRUD) and the checks run by the cron job:
//   processDue          - a reminder whose time has come -> one notification
//   scanUpcomingEvents  - deadlines of saved internships that are close -> one notification each
// Both are safe to run again and again: notifications are de-duplicated by key, and reminders are marked as notified.
const mongoose = require('mongoose');
const env = require('../config/env');
const Reminder = require('../models/Reminder');
const Application = require('../models/Application');
const Internship = require('../models/Internship');
const ApiError = require('../utils/ApiError');
const { REMINDER_TO_NOTIFICATION } = require('../utils/notificationTypes');
const { notify } = require('./notificationService');

const MAX_PER_STUDENT = 1000;
const BATCH = 500;
const HOUR = 3600 * 1000;

const assertId = (id, what) => { if (!mongoose.isValidObjectId(id)) throw new ApiError(400, `Invalid ${what} id`); };
const plain = (d) => (d && typeof d.toObject === 'function' ? d.toObject() : d);

async function checkApplicationOwned(userId, applicationId) {
  if (applicationId === null || applicationId === undefined || applicationId === '') return null;
  assertId(applicationId, 'application');
  const app = await Application.findOne({ _id: applicationId, user: userId });
  if (!app) throw new ApiError(404, 'Application not found'); // someone else's id looks the same as a missing one
  return app._id;
}

async function createReminder(userId, { title, type, dueAt, notes, applicationId }) {
  const application = await checkApplicationOwned(userId, applicationId);
  return plain(await Reminder.create({ user: userId, title, type, dueAt: new Date(dueAt), notes: notes || '', application }));
}

async function getOwned(userId, id) {
  assertId(id, 'reminder');
  const r = await Reminder.findOne({ _id: id, user: userId });
  if (!r) throw new ApiError(404, 'Reminder not found');
  return r;
}

// Only the fields that were sent change. A new due time makes the reminder fire again.
async function updateReminder(userId, id, changes) {
  const r = await getOwned(userId, id);
  if (changes.title !== undefined) r.title = changes.title;
  if (changes.type !== undefined) r.type = changes.type;
  if (changes.notes !== undefined) r.notes = changes.notes;
  if (changes.applicationId !== undefined) r.application = await checkApplicationOwned(userId, changes.applicationId);
  if (changes.dueAt !== undefined) {
    const next = new Date(changes.dueAt);
    if (next.getTime() !== new Date(r.dueAt).getTime()) { r.dueAt = next; r.notifiedAt = null; }
  }
  if (changes.completed !== undefined && changes.completed !== r.completed) {
    r.completed = changes.completed;
    r.completedAt = changes.completed ? new Date() : null;
    if (!changes.completed && new Date(r.dueAt) > new Date()) r.notifiedAt = null; // re-opened before it is due: notify when due
  }
  await r.save();
  return plain(r);
}

async function removeReminder(userId, id) {
  await getOwned(userId, id);
  await Reminder.deleteOne({ _id: id, user: userId });
  return { id };
}

// status: upcoming (not done, not yet due) | overdue (not done, time passed) | completed | all
async function listReminders(userId, query = {}, now = new Date()) {
  const all = (await Reminder.find({ user: userId }).limit(MAX_PER_STUDENT)).map(plain);
  const bucket = (r) => (r.completed ? 'completed' : new Date(r.dueAt) < now ? 'overdue' : 'upcoming');
  const counts = { all: all.length, upcoming: 0, overdue: 0, completed: 0 };
  all.forEach((r) => { counts[bucket(r)] += 1; });
  const status = ['upcoming', 'overdue', 'completed'].includes(query.status) ? query.status : 'all';
  const items = all.filter((r) => status === 'all' || bucket(r) === status)
    .sort((a, b) => (status === 'completed' ? new Date(b.dueAt) - new Date(a.dueAt) : new Date(a.dueAt) - new Date(b.dueAt)));
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 50));
  return { items: items.slice(0, limit).map((r) => ({ ...r, state: bucket(r) })), total: items.length, counts };
}

// ---------- cron work ----------

const fmt = (d) => new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });

// Due reminders -> one notification each. The notification key includes the due time, so editing the time and
// being due again is a new event, while retrying the same event is a no-op.
async function processDue(now = new Date(), deps = {}) {
  const loadDue = deps.loadDue || (() => Reminder.find({ completed: false, notifiedAt: null, dueAt: { $lte: now } }).limit(BATCH));
  const mark = deps.markNotified || ((id) => Reminder.updateOne({ _id: id, notifiedAt: null }, { $set: { notifiedAt: now } }));
  const send = deps.notify || notify;
  let processed = 0;
  for (const r of await loadDue()) {
    await send(r.user, {
      type: REMINDER_TO_NOTIFICATION[r.type] || 'REMINDER',
      title: `Reminder: ${r.title}`,
      message: `Due ${fmt(r.dueAt)}${r.notes ? ` · ${r.notes}` : ''}`,
      link: '/notifications?tab=reminders',
      dedupeKey: `reminder:${r._id}:${new Date(r.dueAt).getTime()}`,
    });
    await mark(r._id); // marked even when the student turned this type off, so it is not retried forever
    processed += 1;
  }
  return { processed };
}

// Heads-up for deadlines of internships the student only saved. (Assessment / assignment / interview dates are handled
// by eventNotificationService with IST calendar-day logic, so they are no longer a rolling-hours check here.)
async function scanUpcomingEvents(now = new Date(), deps = {}) {
  const { deadlineAlertHours } = env.reminders;
  const deadlineEnd = new Date(now.getTime() + deadlineAlertHours * HOUR);
  const send = deps.notify || notify;
  const loadSaved = deps.loadSaved || (() => Application.find({ status: 'SAVED' }).limit(BATCH * 10));
  const loadInternships = deps.loadInternships || ((ids, filter) => Internship.find({ _id: { $in: ids }, ...filter }).select('title company deadline').lean());
  let sent = 0;

  const saved = (await loadSaved()).map(plain);
  const withDeadline = await loadInternships(saved.map((a) => a.internship), { status: 'ACTIVE', deadline: { $gt: now, $lte: deadlineEnd } });
  const byInternship = new Map(withDeadline.map((i) => [String(i._id), i]));
  for (const a of saved) {
    const i = byInternship.get(String(a.internship));
    if (!i) continue;
    await send(a.user, { type: 'DEADLINE', title: `Deadline soon: ${i.title}`, message: `${i.company} closes ${fmt(i.deadline)}. You saved it but have not applied`, link: `/internships/${i._id}`, dedupeKey: `deadline:${i._id}` });
    sent += 1;
  }
  return { sent };
}

module.exports = { createReminder, updateReminder, removeReminder, listReminders, processDue, scanUpcomingEvents };
