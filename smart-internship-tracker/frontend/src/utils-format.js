import { formatIstDate, formatIstDateTime } from './utils-datetime';

// Small display helpers shared by internship pages.
const inr = new Intl.NumberFormat('en-IN');

// Texts for facts the provider did not give us. We never guess: a missing value is said to be missing.
export const MISSING = { stipend: 'Not disclosed', duration: 'Not specified', deadline: 'Not specified', workMode: 'Not specified', location: 'Not specified', event: 'Not scheduled' };

export function formatStipend(item) {
  const { stipendMin, stipendMax, isPaid } = item || {};
  if (isPaid === false) return 'Unpaid'; // only when the listing explicitly says unpaid
  if (typeof stipendMin !== 'number' || typeof stipendMax !== 'number') return MISSING.stipend;
  if (stipendMax <= 0) return MISSING.stipend; // a bare 0 without "unpaid" is missing data, not a stipend of zero
  if (stipendMin === stipendMax) return `₹${inr.format(stipendMax)}/month`;
  return `₹${inr.format(stipendMin)} – ₹${inr.format(stipendMax)}/month`;
}

// Calendar dates are shown in India time (see utils-datetime.js).
export const formatDate = (value) => formatIstDate(value);

export function formatDuration(months) {
  return typeof months === 'number' && months > 0 ? `${months} month${months === 1 ? '' : 's'}` : MISSING.duration;
}

export function timeAgo(value) {
  if (!value) return null;
  const days = Math.floor((Date.now() - new Date(value).getTime()) / 86400000);
  if (days < 0) return 'Today';
  if (days === 0) return 'Today';
  if (days === 1) return '1 day ago';
  if (days < 30) return `${days} days ago`;
  const months = Math.floor(days / 30);
  return months === 1 ? '1 month ago' : `${months} months ago`;
}

export const WORK_MODE_LABEL = { REMOTE: 'Remote', HYBRID: 'Hybrid', ONSITE: 'On-site', UNKNOWN: null };

// "5 min ago", "3 h ago", "2 days ago" for notifications.
export function timeAgoShort(value) {
  if (!value) return '';
  const minutes = Math.floor((Date.now() - new Date(value).getTime()) / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return timeAgo(value);
}

export const formatDateTime = (value) => formatIstDateTime(value);
