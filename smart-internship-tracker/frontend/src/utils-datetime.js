// ALL date handling for events lives here. The rule: dates are stored as exact instants (UTC) by the backend, but
// people think in India time, so every display and every form value is converted with the Asia/Kolkata zone,
// whatever time zone the browser is in. India has no daylight saving, so the offset is a fixed +05:30.
export const IST = 'Asia/Kolkata';
const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;

const toDate = (value) => {
  if (value === null || value === undefined || value === '') return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
};

// "29 Dec 2026"
export function formatIstDate(value, { long = false } = {}) {
  const d = toDate(value);
  return d ? d.toLocaleDateString('en-IN', { timeZone: IST, day: 'numeric', month: long ? 'long' : 'short', year: 'numeric' }) : null;
}

// "29 Dec 2026, 10:00 AM"
export function formatIstDateTime(value, { long = false } = {}) {
  const d = toDate(value);
  if (!d) return null;
  const time = d.toLocaleTimeString('en-IN', { timeZone: IST, hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase();
  return `${formatIstDate(d, { long })}, ${time}`;
}

// The value for <input type="datetime-local">: "YYYY-MM-DDTHH:mm" as seen on a clock in India.
export function toIstInputValue(value) {
  const d = toDate(value);
  return d ? new Date(d.getTime() + IST_OFFSET_MS).toISOString().slice(0, 16) : '';
}

// The value for <input type="date">: the India calendar day.
export function toIstDateInputValue(value) {
  return toIstInputValue(value).slice(0, 10);
}

// What we send to the API for a datetime-local / date input: the same text, labelled as India time (+05:30).
// Sending a zone-less string would be read in the BROWSER's zone by `new Date()`, which is the classic off-by-hours bug.
export function fromIstInput(text) {
  if (!text) return null;
  const clock = text.length === 10 ? `${text}T00:00` : text.slice(0, 16); // "YYYY-MM-DDTHH:mm"
  return toDate(`${clock}:00+05:30`)?.toISOString() ?? null;
}

// India calendar day of an instant, "2026-12-29"
export const istDayKey = (value) => toIstInputValue(value).slice(0, 10);
