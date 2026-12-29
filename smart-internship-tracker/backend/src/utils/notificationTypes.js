// Every kind of notification. `label` is what students see in the preferences screen.
const TYPES = {
  NEW_MATCH: 'New matching internship',
  HIGH_MATCH: 'High-match internship',
  DEADLINE: 'Application deadline',
  OA_REMINDER: 'Assessment (OA) reminder',
  ASSIGNMENT_REMINDER: 'Assignment reminder',
  INTERVIEW_REMINDER: 'Interview reminder',
  STATUS_UPDATE: 'Application status update',
  RESUME_ANALYZED: 'Resume analysis completed',
  ROADMAP_UPDATE: 'Roadmap update',
  REMINDER: 'My reminders (follow-up, preparation)',
};
const TYPE_KEYS = Object.keys(TYPES);

const REMINDER_TYPES = ['OA', 'INTERVIEW', 'DEADLINE', 'FOLLOW_UP', 'PREPARATION'];
// A reminder of kind X produces a notification of kind Y
const REMINDER_TO_NOTIFICATION = { OA: 'OA_REMINDER', INTERVIEW: 'INTERVIEW_REMINDER', DEADLINE: 'DEADLINE', FOLLOW_UP: 'REMINDER', PREPARATION: 'REMINDER' };

module.exports = { TYPES, TYPE_KEYS, REMINDER_TYPES, REMINDER_TO_NOTIFICATION };
