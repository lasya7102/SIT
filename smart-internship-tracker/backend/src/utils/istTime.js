// Everything about "which calendar day is it in India". India (Asia/Kolkata) is UTC+05:30 all year with no daylight
// saving, so a fixed offset is exact and needs no time-zone library. Dates are STORED as UTC instants (the normal
// MongoDB Date) and only INTERPRETED / FORMATTED in IST, which avoids the classic "off by one day" bug.
const IST_OFFSET_MINUTES = 330;
const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

// "2026-12-29" : the IST calendar day that contains this instant.
function istDayKey(date) {
  const d = new Date(new Date(date).getTime() + IST_OFFSET_MINUTES * MINUTE);
  return d.toISOString().slice(0, 10);
}

// The instant at which an IST calendar day starts (00:00 IST == 18:30 UTC the day before).
function istDayStart(dayKey) {
  return new Date(Date.parse(`${dayKey}T00:00:00.000Z`) - IST_OFFSET_MINUTES * MINUTE);
}

function addDays(dayKey, n) {
  return new Date(Date.parse(`${dayKey}T00:00:00.000Z`) + n * DAY).toISOString().slice(0, 10);
}

// A form sends "2026-12-29T10:00" (no zone) or "2026-12-29" (date only): both mean IST. A value that already has a
// zone ("...Z" or "+05:30") is an exact instant and is used as it is.
const HAS_ZONE = /(Z|[+-]\d{2}:?\d{2})$/i;
function parseIstInput(value) {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const text = String(value).trim();
  let iso = text;
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) iso = `${text}T00:00:00+05:30`;
  else if (!HAS_ZONE.test(text)) iso = `${text.length === 16 ? `${text}:00` : text}+05:30`;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

// 'today' | 'tomorrow' | null, comparing IST calendar days (not "within 24 hours").
// An event earlier today (already over) is not announced: that would be misleading.
function eventPeriod(eventDate, now = new Date()) {
  if (!eventDate) return null;
  const event = new Date(eventDate);
  if (Number.isNaN(event.getTime()) || event.getTime() <= new Date(now).getTime()) return null;
  const today = istDayKey(now);
  const day = istDayKey(event);
  if (day === today) return 'today';
  if (day === addDays(today, 1)) return 'tomorrow';
  return null;
}

// Last instant of "tomorrow" in IST: the cron only needs applications with an event before this.
const endOfTomorrowIst = (now = new Date()) => istDayStart(addDays(istDayKey(now), 2));

const IST_FORMAT = { timeZone: 'Asia/Kolkata' };
const formatIstDate = (d) => new Date(d).toLocaleDateString('en-IN', { ...IST_FORMAT, day: 'numeric', month: 'long', year: 'numeric' });
const formatIstTime = (d) => new Date(d).toLocaleTimeString('en-IN', { ...IST_FORMAT, hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase();

module.exports = { IST_OFFSET_MINUTES, istDayKey, istDayStart, addDays, parseIstInput, eventPeriod, endOfTomorrowIst, formatIstDate, formatIstTime };
