import { describe, expect, it } from 'vitest';
import { addDays, dateRange, dayPhrase, diffDays, formatUK, isDateKey, toDateKey } from './dates';

describe('dates', () => {
  it('keys on the local calendar day', () => {
    expect(toDateKey(new Date(2026, 5, 30, 23, 30))).toBe('2026-06-30');
  });

  it('formats as DD/MM/YYYY', () => {
    expect(formatUK('2026-11-08')).toBe('08/11/2026');
  });

  it('adds days across month, year and DST boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-28', 2)).toBe('2026-03-30'); // UK clocks change 29/03/2026
    expect(addDays('2026-10-24', 7)).toBe('2026-10-31');
  });

  it('diffs whole days', () => {
    expect(diffDays('2026-01-01', '2026-02-01')).toBe(31);
    expect(diffDays('2026-02-01', '2026-01-01')).toBe(-31);
  });

  it('builds inclusive ranges and validates keys', () => {
    expect(dateRange('2026-11-27', '2026-11-29')).toEqual(['2026-11-27', '2026-11-28', '2026-11-29']);
    expect(isDateKey('2026-02-30')).toBe(false);
    expect(isDateKey('2026-02-28')).toBe(true);
  });
});

describe('dayPhrase', () => {
  it('reads naturally in a sentence', () => {
    expect(dayPhrase('2026-11-29', '2026-11-29')).toBe('today');
    expect(dayPhrase('2026-11-28', '2026-11-29')).toBe('yesterday');
    expect(dayPhrase('2026-11-27', '2026-11-29')).toBe('Fri 27 Nov');
  });
});
