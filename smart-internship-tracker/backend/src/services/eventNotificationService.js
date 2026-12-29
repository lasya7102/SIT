// Automatic "today" / "tomorrow" notifications for the dates a student saves on an application:
// online assessment, assignment, interview. The student never creates a reminder by hand.
//
// How it stays correct:
//  * planEvents() is a PURE function: (application, listing, now) -> the notifications that should exist right now.
//  * syncApplication() (on every save) and scanEvents() (the cron job) both just make the database match that plan:
//      - missing notifications are created (the unique user+dedupeKey index makes repeats harmless = idempotent),
//      - UNREAD notifications that are no longer part of the plan are deleted (event rescheduled, cleared, over, or
//        the application deleted), so nobody sees outdated information. READ ones stay as history.
//  * "today"/"tomorrow" are IST calendar days, not a rolling 24 hours (see utils/istTime.js).
const Application = require('../models/Application');
const Internship = require('../models/Internship');
const Notification = require('../models/Notification');
const { notify } = require('./notificationService');
const { eventPeriod, istDayKey, endOfTomorrowIst, formatIstDate, formatIstTime } = require('../utils/istTime');

const EVENTS = [
  { field: 'assessmentDate', eventType: 'ASSESSMENT', type: 'OA_REMINDER', noun: 'an online assessment', label: 'Online assessment' },
  { field: 'assignmentDate', eventType: 'ASSIGNMENT', type: 'ASSIGNMENT_REMINDER', noun: 'an assignment', label: 'Assignment' },
  { field: 'interviewDate', eventType: 'INTERVIEW', type: 'INTERVIEW_REMINDER', noun: 'an interview', label: 'Interview' },
];
const EVENT_TYPES = EVENTS.map((e) => e.eventType);
// Once the process is over there is nothing to prepare for.
const INACTIVE_STATUSES = ['REJECTED', 'SELECTED'];
const MAX_SCAN = 5000;

const plainDoc = (d) => (d && typeof d.toObject === 'function' ? d.toObject() : d);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// dedupeKey format: eventType:applicationId:eventDate:notificationPeriod  (eventDate = IST day, e.g. 2026-12-29)
const makeKey = (eventType, applicationId, eventAt, period) => `${eventType}:${applicationId}:${istDayKey(eventAt)}:${period}`;

function planEvents(application, listing, now = new Date()) {
  if (!application || !listing || INACTIVE_STATUSES.includes(application.status)) return [];
  const plan = [];
  for (const ev of EVENTS) {
    const eventAt = application[ev.field];
    const period = eventPeriod(eventAt, now);
    if (!period) continue; // no date (cancelled), already over, or more than a day ahead
    const when = new Date(eventAt);
    plan.push({
      ...ev,
      period,
      key: makeKey(ev.eventType, application._id, when, period),
      title: `${ev.label} ${period}, ${formatIstTime(when)}`,
      message: `${cap(period)} you have ${ev.noun} for ${listing.title} at ${listing.company}.`,
      meta: { applicationId: application._id, eventType: ev.eventType, eventAt: when, period, company: listing.company, role: listing.title },
      detail: `${formatIstDate(when)}, ${formatIstTime(when)}`,
    });
  }
  return plan;
}

async function loadListing(internshipId) {
  return Internship.findById(internshipId).select('title company').lean();
}

// Makes the stored notifications of ONE application match the plan. Returns { created, removed, updated }.
async function reconcile(userId, applicationId, plan) {
  const wanted = new Map(plan.map((p) => [p.key, p]));
  const existing = (await Notification.find({ user: userId, 'meta.applicationId': applicationId })).map(plainDoc);
  let removed = 0; let updated = 0; let created = 0;

  const staleIds = existing.filter((n) => !n.readAt && !wanted.has(n.dedupeKey)).map((n) => n._id);
  if (staleIds.length) removed = (await Notification.deleteMany({ _id: { $in: staleIds } })).deletedCount;

  for (const item of plan) {
    const have = existing.find((n) => n.dedupeKey === item.key);
    if (have) {
      // same day, but the time of day changed: refresh the unread text instead of showing the old time
      if (!have.readAt && (have.message !== item.message || new Date(have.meta?.eventAt).getTime() !== item.meta.eventAt.getTime() || have.title !== item.title)) {
        await Notification.updateOne({ _id: have._id }, { $set: { title: item.title, message: item.message, meta: item.meta } });
        updated += 1;
      }
      continue;
    }
    const made = await notify(userId, { type: item.type, title: item.title, message: item.message, link: '/management', dedupeKey: item.key, meta: item.meta });
    if (made) created += 1;
  }
  return { created, removed, updated };
}

// Called right after a student saves dates: no waiting for the next cron tick.
async function syncApplication(application, now = new Date()) {
  const app = plainDoc(application);
  const listing = await loadListing(app.internship);
  return reconcile(app.user, app._id, planEvents(app, listing, now));
}

// Application deleted: its unread event notifications would point at nothing.
async function removeForApplication(userId, applicationId) {
  const rows = (await Notification.find({ user: userId, 'meta.applicationId': applicationId, readAt: null })).map(plainDoc);
  if (!rows.length) return { removed: 0 };
  return { removed: (await Notification.deleteMany({ _id: { $in: rows.map((r) => r._id) } })).deletedCount };
}

// The cron job. `now` can be injected, which is also how the development script simulates another date and time.
async function scanEvents(now = new Date()) {
  const horizon = endOfTomorrowIst(now);
  const soon = (field) => ({ [field]: { $gt: now, $lt: horizon } });
  const apps = (await Application.find({ $or: EVENTS.map((e) => soon(e.field)) }).limit(MAX_SCAN)).map(plainDoc);

  const listings = apps.length ? await Internship.find({ _id: { $in: [...new Set(apps.map((a) => String(a.internship)))] } }).select('title company').lean() : [];
  const byId = new Map(listings.map((l) => [String(l._id), l]));

  const keep = new Set(); // `${user}|${dedupeKey}` of everything that is still correct
  let created = 0; let updated = 0; let removed = 0;
  for (const app of apps) {
    const plan = planEvents(app, byId.get(String(app.internship)), now);
    plan.forEach((p) => keep.add(`${app.user}|${p.key}`));
    const r = await reconcile(app.user, app._id, plan);
    created += r.created; updated += r.updated; removed += r.removed;
  }

  // Sweep: unread event notifications whose application is gone, whose date was cleared, moved far away or is over.
  const unread = (await Notification.find({ readAt: null, 'meta.applicationId': { $exists: true } }).limit(MAX_SCAN)).map(plainDoc);
  const orphanIds = unread.filter((n) => !keep.has(`${n.user}|${n.dedupeKey}`)).map((n) => n._id);
  if (orphanIds.length) removed += (await Notification.deleteMany({ _id: { $in: orphanIds } })).deletedCount;

  return { created, updated, removed, scanned: apps.length };
}

module.exports = { planEvents, syncApplication, removeForApplication, scanEvents, EVENT_TYPES, makeKey };
