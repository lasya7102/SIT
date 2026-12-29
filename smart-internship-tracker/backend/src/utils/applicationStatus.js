// The stages of a student's pipeline. SAVED is a bookmark, not an application: only the other six mean
// "I have applied". Students may jump to any stage directly (no forced order).
const SAVED = 'SAVED';
const APPLICATION_STATUSES = ['APPLIED', 'OA_PENDING', 'SHORTLISTED', 'INTERVIEW', 'SELECTED', 'REJECTED'];
const ALL_STATUSES = [SAVED, ...APPLICATION_STATUSES];

const STATUS_LABELS = {
  SAVED: 'Saved', APPLIED: 'Applied', OA_PENDING: 'OA Pending', SHORTLISTED: 'Shortlisted',
  INTERVIEW: 'Interview', SELECTED: 'Selected', REJECTED: 'Rejected',
};

module.exports = { SAVED, APPLICATION_STATUSES, ALL_STATUSES, STATUS_LABELS };
