// Turns ONE raw item from IndianAPI into our Internship shape.
// Pure functions only (no database, no network), so they are easy to read and to test.
//
// Documented IndianAPI job fields: id, title, company, about_company, job_description, job_title,
// job_type, location, experience, role_and_responsibility, education_and_skills, apply_link, posted_date.
// The API does NOT document stipend, duration, deadline or a skills list, so we derive what we can
// from the text and leave the rest null. We never invent values.
const crypto = require('crypto');
const { matchSkills } = require('../utils/skills');

const SOURCE = 'indianapi';

const sha1 = (text) => crypto.createHash('sha1').update(text).digest('hex');
const clean = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : v == null ? '' : String(v).trim());
// keep line breaks for long text so descriptions stay readable
const cleanLong = (v) => (typeof v === 'string' ? v.replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim() : '');

// Only internships are kept; the API returns general jobs.
function isInternship(raw) {
  // Title fields and job_type are the reliable signals. `experience` is included because some listings only say
  // "Internship" there. The description is NOT searched: a full-time job that mentions "interns" would slip in.
  const text = [raw.title, raw.job_title, raw.job_type, raw.experience].map(clean).join(' ');
  return /\bintern(ship|s)?\b/i.test(text);
}

// Only allow http(s) links. A "javascript:" link in external data would be an XSS risk when rendered.
function safeUrl(value) {
  const v = clean(value);
  if (!v) return '';
  try {
    const url = new URL(v);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : '';
  } catch {
    return '';
  }
}

function parseDate(value) {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function detectWorkMode(text) {
  const t = text.toLowerCase();
  if (/\bhybrid\b/.test(t)) return 'HYBRID';
  if (/\b(remote|work from home|wfh)\b/.test(t)) return 'REMOTE';
  if (/\b(on-?site|in-?office|work from office|wfo)\b/.test(t)) return 'ONSITE';
  return 'UNKNOWN';
}

// "10k" -> 10000, "10,000" -> 10000
function toAmount(digits, k) {
  const n = Number(String(digits).replace(/,/g, ''));
  if (!Number.isFinite(n)) return null;
  return k ? n * 1000 : n;
}

const MAX_PLAUSIBLE_MONTHLY_STIPEND = 150000; // INR per month

// Conservative: only reads amounts that carry an explicit INR marker, skips yearly pay (LPA / per annum).
function parseStipend(text) {
  const t = text.toLowerCase();
  if (/\bunpaid\b|\bno stipend\b|\bvoluntary\b/.test(t)) return { stipendMin: 0, stipendMax: 0, isPaid: false };

  const re = /(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d+)?)\s*(k)?(?:\s*(?:-|–|to)\s*(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d+)?)\s*(k)?)?\s*(\/?\s*(?:per\s*)?(month|mo|year|yr|annum|lpa|pa))?/i;
  const m = t.match(re);
  if (!m) return { stipendMin: null, stipendMax: null, isPaid: null };

  const unit = (m[6] || '').toLowerCase();
  const unknown = { stipendMin: null, stipendMax: null, isPaid: null };
  if (/year|yr|annum|lpa|pa/.test(unit)) return unknown;
  // A salary / CTC / package figure is a yearly full-time number, not a monthly stipend: never show it as one.
  const around = t.slice(Math.max(0, m.index - 40), m.index + m[0].length + 40);
  if (/\b(ctc|package|lpa|per annum|annual|p\.a\.)\b/.test(around) && !/stipend/.test(around)) return unknown;

  const a = toAmount(m[1], m[2]);
  const b = m[3] ? toAmount(m[3], m[4] || m[2]) : a;
  if (a == null || b == null) return { stipendMin: null, stipendMax: null, isPaid: null };
  const min = Math.min(a, b);
  const max = Math.max(a, b);
  // Sanity cap: an amount with no "per month" marker that is above this is almost certainly a yearly figure.
  if (!unit && max > MAX_PLAUSIBLE_MONTHLY_STIPEND) return unknown;
  if (max > MAX_PLAUSIBLE_MONTHLY_STIPEND * 5) return unknown;
  return { stipendMin: min, stipendMax: max, isPaid: max > 0 };
}

function parseDuration(text) {
  const m = text.toLowerCase().match(/(\d+)\s*(?:-|to)?\s*(?:\d+)?\s*months?/);
  if (!m) return null;
  const n = Number(m[1]);
  return n > 0 && n <= 24 ? n : null;
}

// Not in the documented API, but cheap to support if the source ever adds one.
function pickDeadline(raw) {
  return parseDate(raw.deadline || raw.last_date || raw.application_deadline || raw.apply_by);
}

// If the source ever tells us a listing is closed, we honour it ("source-confirmed removal").
function isSourceClosed(raw) {
  if (raw.is_active === false || raw.active === false) return true;
  const status = clean(raw.status || raw.job_status).toLowerCase();
  return ['closed', 'inactive', 'removed', 'expired', 'filled'].includes(status);
}

const normalizeForKey = (v) => clean(v).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

function makeFingerprint({ company, title, location }) {
  return sha1([company, title, location].map(normalizeForKey).join('|'));
}

// The fields that, when changed, mean "the listing was updated".
function makeContentHash(item) {
  const tracked = {
    title: item.title, company: item.company, location: item.location, jobType: item.jobType,
    experience: item.experience, description: item.description, aboutCompany: item.aboutCompany,
    responsibilities: item.responsibilities, educationAndSkills: item.educationAndSkills,
    applyLink: item.applyLink, stipendMin: item.stipendMin, stipendMax: item.stipendMax,
    durationMonths: item.durationMonths, postedAt: item.postedAt ? item.postedAt.toISOString() : null,
    deadline: item.deadline ? item.deadline.toISOString() : null, skills: item.skills, workMode: item.workMode,
  };
  return sha1(JSON.stringify(tracked));
}

// Returns a normalized object, or null when the item should be skipped (not an internship / unusable).
function normalizeIndianApiItem(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (!isInternship(raw)) return null;

  // `title` and `job_title` are two documented fields. The display title prefers `title`; the other is kept in jobTitle.
  const jobTitle = clean(raw.job_title);
  const title = clean(raw.title) || jobTitle;
  const company = clean(raw.company);
  if (!title || !company) return null; // cannot identify or show it

  const location = clean(raw.location);
  const description = cleanLong(raw.job_description);
  const responsibilities = cleanLong(raw.role_and_responsibility);
  const educationAndSkills = cleanLong(raw.education_and_skills);
  const aboutCompany = cleanLong(raw.about_company);

  // Skills are searched in the requirement fields first; the description is a fallback source.
  const skillText = [educationAndSkills, responsibilities, description, title].join('\n');
  const allText = [title, location, description, responsibilities, educationAndSkills].join('\n');

  const externalId = raw.id !== undefined && raw.id !== null && clean(raw.id) !== '' ? String(raw.id) : null;
  const fingerprint = makeFingerprint({ company, title, location });

  const item = {
    source: SOURCE,
    externalId,
    sourceKey: externalId ? `${SOURCE}:${externalId}` : `${SOURCE}:fp:${fingerprint}`,
    fingerprint,
    title,
    jobTitle,
    company,
    location,
    workMode: detectWorkMode(`${location}\n${allText}`),
    jobType: clean(raw.job_type),
    experience: clean(raw.experience),
    description,
    aboutCompany,
    responsibilities,
    educationAndSkills,
    skills: matchSkills(skillText),
    applyLink: safeUrl(raw.apply_link),
    ...parseStipend(allText),
    durationMonths: parseDuration(allText),
    postedAt: parseDate(raw.posted_date),
    deadline: pickDeadline(raw),
    sourceClosed: isSourceClosed(raw),
  };
  item.contentHash = makeContentHash(item);
  return item;
}

module.exports = { normalizeIndianApiItem, isInternship, parseStipend, parseDuration, detectWorkMode, safeUrl, SOURCE };
