// Application management: save / unsave, direct status changes with history, details, listing and stats.
// Every function receives the student's id from the login token (req.user), never from the request body.
const mongoose = require('mongoose');
const Application = require('../models/Application');
const Internship = require('../models/Internship');
const ApiError = require('../utils/ApiError');
const { notify } = require('./notificationService');
const { STATUS_LABELS } = require('../utils/applicationStatus');
const { SAVED, APPLICATION_STATUSES, ALL_STATUSES } = require('../utils/applicationStatus');
const { parseIstInput, istDayKey, istDayStart } = require('../utils/istTime');
const eventNotifications = require('./eventNotificationService');

const MAX_APPLICATIONS = 2000; // safety cap; listing/filtering happens in memory (a student has tens, not millions)
const INTERNSHIP_FIELDS = 'title jobTitle company location workMode jobType stipendMin stipendMax isPaid durationMonths skills applyLink status deadline';

const assertId = (id, what) => { if (!mongoose.isValidObjectId(id)) throw new ApiError(400, `Invalid ${what} id`); };

async function requireInternship(internshipId) {
  assertId(internshipId, 'internship');
  const internship = await Internship.findById(internshipId).select('title company').lean();
  if (!internship) throw new ApiError(404, 'Internship not found');
  return internship;
}

// Find-or-create without ever making a duplicate. If two requests race, the unique index rejects the second
// create (E11000) and we simply load the record the first request made.
async function findOrCreate(userId, internshipId, firstStatus, now) {
  const existing = await Application.findOne({ user: userId, internship: internshipId });
  if (existing) return { application: existing, created: false };
  try {
    const application = await Application.create({
      user: userId, internship: internshipId, status: firstStatus, statusChangedAt: now,
      appliedAt: firstStatus === SAVED ? null : now,
      history: [{ from: null, to: firstStatus, at: now }],
    });
    return { application, created: true };
  } catch (err) {
    if (err.code !== 11000) throw err;
    const application = await Application.findOne({ user: userId, internship: internshipId });
    if (!application) throw err;
    return { application, created: false };
  }
}

// "Save internship": idempotent and never downgrades. Saving something already applied to changes nothing.
async function saveInternship(userId, internshipId) {
  await requireInternship(internshipId);
  const { application, created } = await findOrCreate(userId, internshipId, SAVED, new Date());
  return { application, created };
}

// Direct status action (Applied, OA Pending, Shortlisted, Interview, Selected, Rejected). Creates the record if
// needed, otherwise updates it. Choosing the current status again is a no-op (no fake history entry).
async function setStatus(userId, internshipId, status) {
  if (!APPLICATION_STATUSES.includes(status)) throw new ApiError(400, `Status must be one of ${APPLICATION_STATUSES.join(', ')}`);
  const internship = await requireInternship(internshipId);
  const now = new Date();
  const { application, created } = await findOrCreate(userId, internshipId, status, now);
  if (created || application.status === status) {
    if (created) await announceStatus(userId, application, internship);
    return { application, created, changed: created };
  }

  application.history.push({ from: application.status, to: status, at: now });
  application.status = status;
  application.statusChangedAt = now;
  if (!application.appliedAt) application.appliedAt = now; // first time leaving SAVED
  await application.save();
  await announceStatus(userId, application, internship);
  return { application, created: false, changed: true };
}

// "Application status update" notification. Key = application + number of history entries, so each real change
// is announced once. Dates are needed for the reminders, so OA / interview statuses say where to add them.
const DATE_HINT = { OA_PENDING: ' Add the assessment date in Internship Management to get a reminder.', INTERVIEW: ' Add the interview date in Internship Management to get a reminder.' };
function announceStatus(userId, application, internship) {
  return notify(userId, {
    type: 'STATUS_UPDATE',
    title: `Status updated: ${STATUS_LABELS[application.status]}`,
    message: `${internship.title} at ${internship.company}.${DATE_HINT[application.status] || ''}`,
    link: '/management',
    dedupeKey: `status:${application._id}:${application.history.length}`,
  });
}

const EVENT_FIELDS = ['assessmentDate', 'assignmentDate', 'interviewDate'];
const DETAIL_FIELDS = [...EVENT_FIELDS, 'appliedAt', 'notes'];

// Edit schedule dates, applied date and notes. Only fields present in `changes` are touched; null clears a date.
async function updateDetails(userId, applicationId, changes) {
  assertId(applicationId, 'application');
  const application = await Application.findOne({ _id: applicationId, user: userId }); // owner check = part of the query
  if (!application) throw new ApiError(404, 'Application not found');
  DETAIL_FIELDS.forEach((field) => {
    if (changes[field] === undefined) return;
    if (field === 'notes') application.notes = changes.notes;
    // A form value without a zone means India time; storing it as a UTC instant keeps the calendar day correct.
    else application[field] = changes[field] === null ? null : parseIstInput(changes[field]);
  });
  await application.save();
  // Notifications follow the dates automatically: a changed or cleared date retires the old alert, a new one creates it.
  // Best effort: the dates are already saved, so a notification problem must not turn a successful save into an error.
  if (EVENT_FIELDS.some((f) => changes[f] !== undefined)) {
    await eventNotifications.syncApplication(application).catch((err) => console.error(`[events] could not sync notifications: ${err.message}`));
  }
  const [withListing] = await attachListings([plain(application)]);
  return withListing;
}

// Removes the record (unsave for SAVED items, "remove from tracker" otherwise).
async function removeApplication(userId, applicationId) {
  assertId(applicationId, 'application');
  const application = await Application.findOne({ _id: applicationId, user: userId });
  if (!application) throw new ApiError(404, 'Application not found');
  await Application.deleteOne({ _id: applicationId, user: userId });
  await eventNotifications.removeForApplication(userId, application._id).catch((err) => console.error(`[events] cleanup failed: ${err.message}`));
  return { id: String(application._id), internship: String(application.internship), wasStatus: application.status };
}

// ---------- reading ----------

const plain = (doc) => (typeof doc.toObject === 'function' ? doc.toObject() : { ...doc });

async function attachListings(apps) {
  const ids = [...new Set(apps.map((a) => String(a.internship?._id || a.internship)))];
  const internships = ids.length ? await Internship.find({ _id: { $in: ids } }).select(INTERNSHIP_FIELDS).lean() : [];
  const byId = new Map(internships.map((i) => [String(i._id), i]));
  return apps.map((a) => {
    // `internship` is a plain id string for the client; a populated object is also tolerated.
    const internshipId = String(a.internship?._id || a.internship);
    const i = byId.get(internshipId);
    return {
      ...a,
      _id: String(a._id),
      internship: internshipId,
      // `availability` = the listing's own status (ACTIVE/EXPIRED/...), kept apart from the application status
      listing: i ? { _id: String(i._id), title: i.title, jobTitle: i.jobTitle || '', company: i.company, location: i.location, workMode: i.workMode, jobType: i.jobType, stipendMin: i.stipendMin, stipendMax: i.stipendMax, isPaid: i.isPaid, durationMonths: i.durationMonths ?? null, skills: i.skills || [], applyLink: i.applyLink, deadline: i.deadline, availability: i.status } : null,
    };
  });
}

async function loadWithInternships(userId) {
  const apps = (await Application.find({ user: userId }).limit(MAX_APPLICATIONS)).map(plain);
  return attachListings(apps);
}

const countByStatus = (apps) => {
  const counts = Object.fromEntries(ALL_STATUSES.map((s) => [s, 0]));
  apps.forEach((a) => { counts[a.status] += 1; });
  return { ALL: apps.length, ...counts };
};

const time = (d) => (d ? new Date(d).getTime() : -Infinity);
const SORTERS = {
  recent: (a, b) => time(b.statusChangedAt) - time(a.statusChangedAt),
  oldest: (a, b) => time(a.statusChangedAt) - time(b.statusChangedAt),
  applied: (a, b) => time(b.appliedAt) - time(a.appliedAt), // never-applied (saved) items last
  company: (a, b) => (a.listing?.company || '').localeCompare(b.listing?.company || ''),
};

// Management page list. Tab counts ignore the search/filters so the tabs always show the real totals.
async function listApplications(userId, query = {}) {
  const all = await loadWithInternships(userId);
  const counts = countByStatus(all);
  const companies = [...new Set(all.map((a) => a.listing?.company).filter(Boolean))].sort((a, b) => a.localeCompare(b));

  const status = ALL_STATUSES.includes(query.status) ? query.status : null; // anything else (incl. "ALL") = no status filter
  const text = String(query.search || '').trim().toLowerCase();
  const role = String(query.role || '').trim().toLowerCase();
  const company = String(query.company || '').trim().toLowerCase();

  let items = all.filter((a) => {
    if (status && a.status !== status) return false;
    const l = a.listing || {};
    if (company && (l.company || '').toLowerCase() !== company) return false;
    if (role && !(l.title || '').toLowerCase().includes(role)) return false;
    if (text && ![l.title, l.company, l.location, a.notes].some((v) => (v || '').toLowerCase().includes(text))) return false;
    return true;
  });
  items.sort(SORTERS[query.sort] || SORTERS.recent);

  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(query.limit) || 20));
  const total = items.length;
  items = items.slice((page - 1) * limit, page * limit);
  return { items, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)), counts, companies };
}

// { internshipId: { id, status } } so every card can show the right button without one request per card.
async function statusMap(userId) {
  const apps = await Application.find({ user: userId }).limit(MAX_APPLICATIONS);
  return Object.fromEntries(apps.map((a) => [String(a.internship), { id: String(a._id), status: a.status }]));
}

// Dashboard: counts per stage and the next dated events (assessments / assignments / interviews from today on, IST).
async function getStats(userId, now = new Date()) {
  const all = await loadWithInternships(userId);
  const counts = countByStatus(all);
  // "Today" starts at 00:00 India time, whatever time zone the server runs in.
  const startOfToday = istDayStart(istDayKey(now));
  const upcoming = [];
  all.forEach((a) => {
    [['ASSESSMENT', a.assessmentDate], ['ASSIGNMENT', a.assignmentDate], ['INTERVIEW', a.interviewDate]].forEach(([type, date]) => {
      if (date && new Date(date) >= startOfToday) upcoming.push({ applicationId: a._id, internshipId: a.internship, company: a.listing?.company || null, title: a.listing?.title || null, type, date });
    });
  });
  upcoming.sort((x, y) => new Date(x.date) - new Date(y.date));
  return { counts, applied: counts.ALL - counts.SAVED, upcoming: upcoming.slice(0, 5) };
}

module.exports = { saveInternship, setStatus, updateDetails, removeApplication, listApplications, statusMap, getStats };
