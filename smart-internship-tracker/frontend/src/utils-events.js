// The three dated steps of an application, in one place so cards, the dashboard and notifications agree.
import { formatIstDateTime } from './utils-datetime';
import { MISSING } from './utils-format';

export const EVENTS = [
  { field: 'assessmentDate', type: 'ASSESSMENT', label: 'Online Assessment', short: 'Assessment' },
  { field: 'assignmentDate', type: 'ASSIGNMENT', label: 'Assignment', short: 'Assignment' },
  { field: 'interviewDate', type: 'INTERVIEW', label: 'Interview', short: 'Interview' },
];

export const EVENT_LABEL = Object.fromEntries(EVENTS.map((e) => [e.type, e.label]));

// "29 Dec 2026, 10:00 AM" in India time, or "Not scheduled". Never "Invalid Date" or "null".
export const describeEvent = (value) => formatIstDateTime(value) || MISSING.event;

// Toast texts requested for the feature.
export function savedMessage(event, hadValue) {
  if (hadValue) return `${event.short} schedule updated successfully.`;
  return `${event.short} scheduled successfully.`;
}
export const clearedMessage = (event) => `${event.short} schedule cleared.`;
