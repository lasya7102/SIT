// Builds the MongoDB query for the All Internships page from URL query parameters.
const Internship = require('../models/Internship');
const { normalizeSkill } = require('../utils/skills');

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const rx = (text) => new RegExp(escapeRegex(text.trim()), 'i');
const num = (v) => (v === undefined || v === '' || Number.isNaN(Number(v)) ? null : Number(v));

const SORTS = {
  recent: { postedAt: -1, _id: -1 },
  stipendHigh: { stipendMax: -1, postedAt: -1 },
  stipendLow: { stipendMin: 1, postedAt: -1 },
  company: { company: 1, title: 1 },
  deadline: { deadline: 1, postedAt: -1 }, // listings without a deadline are removed by the filter below
};

function buildFilter(q) {
  const and = [];

  // availability: ACTIVE by default; STALE ("may be closed") only when asked for
  const statuses = ['ACTIVE'];
  if (q.includeStale === 'true') statuses.push('STALE');
  and.push({ status: { $in: statuses } });

  if (q.search && q.search.trim()) {
    const r = rx(q.search);
    and.push({ $or: [{ title: r }, { company: r }, { location: r }, { skills: r }] });
  }
  if (q.role && q.role.trim()) and.push({ title: rx(q.role) });
  if (q.company && q.company.trim()) and.push({ company: rx(q.company) });
  if (q.location && q.location.trim()) and.push({ location: rx(q.location) });
  if (['REMOTE', 'HYBRID', 'ONSITE'].includes(q.workMode)) and.push({ workMode: q.workMode });

  // listing's stipend range must overlap the requested range; listings with unknown stipend are excluded
  const minS = num(q.minStipend);
  const maxS = num(q.maxStipend);
  if (minS !== null) and.push({ stipendMax: { $gte: minS } });
  if (maxS !== null) and.push({ stipendMin: { $lte: maxS } });

  if (q.paid === 'true') and.push({ isPaid: true });
  if (q.paid === 'false') and.push({ isPaid: false });

  if (q.skills && q.skills.trim()) {
    const wanted = q.skills.split(',').map(normalizeSkill).filter(Boolean);
    if (wanted.length) and.push({ skills: { $all: wanted } }); // must require ALL selected skills
  }

  const maxDuration = num(q.maxDuration);
  const minDuration = num(q.minDuration);
  if (minDuration !== null) and.push({ durationMonths: { $gte: minDuration } });
  if (maxDuration !== null) and.push({ durationMonths: { $lte: maxDuration } });

  const postedWithin = num(q.postedWithin);
  if (postedWithin !== null && postedWithin > 0) and.push({ postedAt: { $gte: new Date(Date.now() - postedWithin * 86400000) } });

  if (q.sort === 'stipendLow') and.push({ stipendMin: { $ne: null } });
  if (q.sort === 'stipendHigh') and.push({ stipendMax: { $ne: null } });
  if (q.sort === 'deadline') and.push({ deadline: { $ne: null } });

  return and.length ? { $and: and } : {};
}

// List fields only: the big text fields are kept for the detail endpoint.
const LIST_FIELDS = 'title company location workMode jobType stipendMin stipendMax isPaid durationMonths skills applyLink postedAt deadline status source lastVerifiedAt';

async function listInternships(q) {
  const page = Math.max(1, num(q.page) || 1);
  const limit = Math.min(50, Math.max(1, num(q.limit) || 12));
  const filter = buildFilter(q);
  const sort = SORTS[q.sort] || SORTS.recent;

  const [items, total] = await Promise.all([
    Internship.find(filter).select(LIST_FIELDS).sort(sort).skip((page - 1) * limit).limit(limit).lean(),
    Internship.countDocuments(filter),
  ]);
  return { items, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
}

// Data for the filter dropdowns + "last sync" info.
async function getMeta() {
  const activeOnly = { status: { $in: ['ACTIVE', 'STALE'] } };
  const SyncRun = require('../models/SyncRun');
  const [total, active, companies, locations, lastRun, latestFinished] = await Promise.all([
    Internship.estimatedDocumentCount(),
    Internship.countDocuments({ status: 'ACTIVE' }),
    Internship.distinct('company', activeOnly),
    Internship.distinct('location', activeOnly),
    SyncRun.findOne({ status: { $in: ['SUCCESS', 'PARTIAL'] } }).sort({ startedAt: -1 }).select('startedAt finishedAt status').lean(),
    SyncRun.findOne({ status: { $in: ['SUCCESS', 'PARTIAL', 'FAILED'] } }).sort({ startedAt: -1 }).select('status').lean(),
  ]);
  const sorted = (arr) => arr.filter(Boolean).sort((a, b) => a.localeCompare(b)).slice(0, 300);
  return { total, active, companies: sorted(companies), locations: sorted(locations), lastSync: lastRun || null,
    // true when the most recent finished run could not load new listings: the page then shows the saved ones with a notice.
    // Only a yes/no goes to students; error texts stay in the admin sync history.
    lastSyncFailed: latestFinished ? latestFinished.status === 'FAILED' : false };
}

module.exports = { listInternships, getMeta, buildFilter, LIST_FIELDS };
