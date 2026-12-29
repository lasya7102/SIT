const { istDayKey, istDayStart, addDays, parseIstInput, eventPeriod, endOfTomorrowIst, formatIstDate, formatIstTime } = require('../src/utils/istTime');

const ist = (s) => new Date(`${s}+05:30`);

describe('IST calendar-day helpers', () => {
  test('day key flips at 00:00 IST (18:30 UTC), not at UTC midnight', () => {
    expect(istDayKey('2026-12-28T18:29:59Z')).toBe('2026-12-28');
    expect(istDayKey('2026-12-28T18:30:00Z')).toBe('2026-12-29');
    expect(istDayKey(ist('2026-12-29T00:00:00'))).toBe('2026-12-29');
    expect(istDayKey(ist('2026-12-28T23:59:59'))).toBe('2026-12-28');
  });
  test('day start, month and year rollover', () => {
    expect(istDayStart('2026-12-29').toISOString()).toBe('2026-12-28T18:30:00.000Z');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
  });
  test('form values without a zone are India time; with a zone they are exact', () => {
    expect(parseIstInput('2026-12-29T10:00').toISOString()).toBe('2026-12-29T04:30:00.000Z');
    expect(parseIstInput('2026-12-29T10:00:30').toISOString()).toBe('2026-12-29T04:30:30.000Z');
    expect(parseIstInput('2026-12-29').toISOString()).toBe('2026-12-28T18:30:00.000Z'); // date-only: no off-by-one
    expect(parseIstInput('2026-12-29T10:00:00.000Z').toISOString()).toBe('2026-12-29T10:00:00.000Z');
    expect(parseIstInput('2026-12-29T10:00:00+05:30').toISOString()).toBe('2026-12-29T04:30:00.000Z');
    expect(parseIstInput(null)).toBeNull();
    expect(parseIstInput('')).toBeNull();
    expect(parseIstInput('not a date')).toBeNull();
  });
  test('today / tomorrow are calendar days', () => {
    const now = ist('2026-12-28T09:00:00');
    expect(eventPeriod(ist('2026-12-28T18:00:00'), now)).toBe('today');
    expect(eventPeriod(ist('2026-12-29T00:00:00'), now)).toBe('tomorrow'); // 15 h away
    expect(eventPeriod(ist('2026-12-29T23:59:00'), now)).toBe('tomorrow'); // 39 h away, still "tomorrow"
    expect(eventPeriod(ist('2026-12-30T00:00:00'), now)).toBeNull();
    expect(eventPeriod(ist('2026-12-28T08:59:00'), now)).toBeNull(); // earlier today: over
    expect(eventPeriod(ist('2026-12-27T20:00:00'), now)).toBeNull();
    expect(eventPeriod(null, now)).toBeNull();
    expect(eventPeriod('garbage', now)).toBeNull();
  });
  test('midnight boundary: one minute before and after', () => {
    const event = ist('2026-12-29T00:30:00');
    expect(eventPeriod(event, ist('2026-12-28T23:59:00'))).toBe('tomorrow');
    expect(eventPeriod(event, ist('2026-12-29T00:01:00'))).toBe('today');
    expect(eventPeriod(event, ist('2026-12-29T00:31:00'))).toBeNull();
  });
  test('works across New Year', () => {
    expect(eventPeriod(ist('2027-01-01T10:00:00'), ist('2026-12-31T20:00:00'))).toBe('tomorrow');
  });
  test('server time zone does not matter (same result under any TZ because only UTC maths is used)', () => {
    expect(istDayKey(new Date(Date.UTC(2026, 11, 28, 20, 0)))).toBe('2026-12-29');
  });
  test('horizon is the end of tomorrow in IST', () => {
    expect(endOfTomorrowIst(ist('2026-12-28T09:00:00')).toISOString()).toBe(ist('2026-12-30T00:00:00').toISOString());
  });
  test('formatting uses Asia/Kolkata', () => {
    expect(formatIstDate('2026-12-29T04:30:00Z')).toBe('29 December 2026');
    expect(formatIstTime('2026-12-29T04:30:00Z')).toBe('10:00 AM');
    expect(formatIstDate('2026-12-28T20:00:00Z')).toBe('29 December 2026'); // UTC still 28th
  });
});
