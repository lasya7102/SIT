import { describe, it, expect } from 'vitest';
import { formatIstDate, formatIstDateTime, toIstInputValue, toIstDateInputValue, fromIstInput, istDayKey } from '../utils-datetime';
import { formatStipend, formatDuration, formatDate, MISSING } from '../utils-format';
import { describeEvent, savedMessage, clearedMessage, EVENTS } from '../utils-events';

describe('India-time date helpers', () => {
  it('formats an instant in Asia/Kolkata regardless of the browser zone', () => {
    expect(formatIstDateTime('2026-12-29T04:30:00.000Z')).toBe('29 Dec 2026, 10:00 AM');
    expect(formatIstDateTime('2026-12-29T04:30:00.000Z', { long: true })).toBe('29 December 2026, 10:00 AM');
    expect(formatIstDateTime('2026-12-29T12:30:00.000Z')).toBe('29 Dec 2026, 6:00 PM');
  });
  it('late-evening UTC is already the next day in India (no off-by-one)', () => {
    expect(formatIstDate('2026-12-28T20:00:00.000Z')).toBe('29 Dec 2026');
    expect(formatDate('2026-12-28T18:30:00.000Z')).toBe('29 Dec 2026');
    expect(istDayKey('2026-12-28T18:29:00.000Z')).toBe('2026-12-28');
  });
  it('input values are India clock time and round-trip exactly', () => {
    const stored = '2026-12-29T04:30:00.000Z';
    expect(toIstInputValue(stored)).toBe('2026-12-29T10:00');
    expect(fromIstInput('2026-12-29T10:00')).toBe(stored);
    expect(fromIstInput(toIstInputValue(stored))).toBe(stored);
  });
  it('date-only inputs map to India midnight and back to the same day', () => {
    expect(fromIstInput('2026-12-29')).toBe('2026-12-28T18:30:00.000Z');
    expect(toIstDateInputValue('2026-12-28T18:30:00.000Z')).toBe('2026-12-29');
  });
  it('empty, missing or invalid values never produce "Invalid Date"', () => {
    for (const bad of [null, undefined, '', 'garbage', {}, NaN]) {
      expect(formatIstDateTime(bad)).toBeNull();
      expect(formatIstDate(bad)).toBeNull();
      expect(toIstInputValue(bad)).toBe('');
    }
    expect(fromIstInput('')).toBeNull();
    expect(fromIstInput('nonsense')).toBeNull();
  });
});

describe('missing-value wording', () => {
  it('stipend', () => {
    expect(formatStipend({})).toBe('Not disclosed');
    expect(formatStipend({ stipendMin: null, stipendMax: null, isPaid: null })).toBe('Not disclosed');
    expect(formatStipend({ stipendMin: 0, stipendMax: 0, isPaid: null })).toBe('Not disclosed'); // never a bare ₹0
    expect(formatStipend({ stipendMin: 0, stipendMax: 0, isPaid: false })).toBe('Unpaid');
    expect(formatStipend({ stipendMin: 10000, stipendMax: 15000, isPaid: true })).toBe('₹10,000 – ₹15,000/month');
    expect(formatStipend({ stipendMin: 20000, stipendMax: 20000, isPaid: true })).toBe('₹20,000/month');
    expect(formatStipend(undefined)).toBe('Not disclosed');
  });
  it('duration, deadline, events', () => {
    expect(formatDuration(null)).toBe('Not specified');
    expect(formatDuration(0)).toBe('Not specified');
    expect(formatDuration(1)).toBe('1 month');
    expect(formatDuration(6)).toBe('6 months');
    expect(MISSING).toMatchObject({ deadline: 'Not specified', workMode: 'Not specified', event: 'Not scheduled' });
    expect(describeEvent(null)).toBe('Not scheduled');
    expect(describeEvent('nope')).toBe('Not scheduled');
    expect(describeEvent('2026-12-29T04:30:00.000Z')).toBe('29 Dec 2026, 10:00 AM');
  });
  it('toast wording', () => {
    const [oa, assignment, interview] = EVENTS;
    expect(savedMessage(assignment, false)).toBe('Assignment scheduled successfully.');
    expect(savedMessage(interview, true)).toBe('Interview schedule updated successfully.');
    expect(savedMessage(oa, false)).toBe('Assessment scheduled successfully.');
    expect(clearedMessage(interview)).toBe('Interview schedule cleared.');
  });
});
