import { describe, expect, it } from 'vitest';
import type { CycleRecord } from '../types';
import {
  classifyCycleDay,
  completedCycleLengths,
  estimateCycleLength,
  estimatePeriodLength,
  extendedLateNote,
  getCycleStatus,
  median,
  periodEditError,
  predictNextPeriod,
  recomputeCycleLengths,
} from './cycle';
import { addDays } from './dates';

const settings = { defaultCycleLength: 28, defaultPeriodLength: 5 };

/** Build cycles from consecutive lengths starting at `first`. */
function cyclesFrom(first: string, lengths: number[], periodDays = 5): CycleRecord[] {
  const out: CycleRecord[] = [];
  let start = first;
  for (let i = 0; i <= lengths.length; i++) {
    out.push({ id: `c${i}`, startDate: start, endDate: addDays(start, periodDays - 1) });
    const len = lengths[i];
    if (len !== undefined) start = addDays(start, len);
  }
  return out;
}

describe('median', () => {
  it('handles odd and even counts', () => {
    expect(median([30, 26, 28])).toBe(28);
    expect(median([26, 28, 30, 32])).toBe(29);
    expect(median([])).toBeNaN();
  });
});

describe('recomputeCycleLengths', () => {
  it('derives lengths from consecutive starts and leaves the latest open', () => {
    const r = recomputeCycleLengths([
      { id: 'b', startDate: '2026-02-01' },
      { id: 'a', startDate: '2026-01-01' },
    ]);
    expect(r).toEqual([
      { id: 'a', startDate: '2026-01-01', lengthDays: 31 },
      { id: 'b', startDate: '2026-02-01' },
    ]);
  });
});

describe('estimateCycleLength', () => {
  it('falls back to the default with fewer than 3 completed cycles', () => {
    const c = cyclesFrom('2026-01-01', [30, 30]);
    expect(estimateCycleLength(c, 28)).toEqual({ length: 28, basedOn: 0, source: 'default' });
  });

  it('uses the median of the last 3 completed cycles', () => {
    const c = cyclesFrom('2026-01-01', [26, 32, 30]);
    expect(estimateCycleLength(c, 28)).toEqual({ length: 30, basedOn: 3, source: 'history' });
  });

  it('only considers the most recent 6 cycles', () => {
    const c = cyclesFrom('2025-01-01', [40, 40, 40, 27, 27, 27, 29, 29, 29]);
    // last six: 27,27,27,29,29,29 → median 28
    expect(estimateCycleLength(c, 31).length).toBe(28);
  });

  it('ignores implausible gaps (missed logs)', () => {
    const c = cyclesFrom('2026-01-01', [28, 90, 28, 30]);
    expect(completedCycleLengths(c)).toEqual([30, 28, 28]);
  });
});

describe('estimatePeriodLength', () => {
  it('uses the median of logged periods, else the default', () => {
    expect(estimatePeriodLength(cyclesFrom('2026-01-01', [28, 28], 4), 5)).toBe(4);
    expect(estimatePeriodLength([{ id: 'x', startDate: '2026-01-01' }], 5)).toBe(5);
  });
});

describe('classifyCycleDay', () => {
  it('classifies a 28-day cycle', () => {
    expect(classifyCycleDay(1, 28, 5)).toBe('menstrual');
    expect(classifyCycleDay(5, 28, 5)).toBe('menstrual');
    expect(classifyCycleDay(6, 28, 5)).toBe('follicular');
    expect(classifyCycleDay(12, 28, 5)).toBe('follicular');
    expect(classifyCycleDay(13, 28, 5)).toBe('ovulatory');
    expect(classifyCycleDay(14, 28, 5)).toBe('ovulatory');
    expect(classifyCycleDay(15, 28, 5)).toBe('ovulatory');
    expect(classifyCycleDay(16, 28, 5)).toBe('luteal');
    expect(classifyCycleDay(28, 28, 5)).toBe('luteal');
  });

  it('shifts ovulation later for longer cycles', () => {
    expect(classifyCycleDay(14, 35, 5)).toBe('follicular');
    expect(classifyCycleDay(21, 35, 5)).toBe('ovulatory');
  });

  it('lets menstrual win when a short cycle overlaps the ovulation window', () => {
    expect(classifyCycleDay(6, 21, 6)).toBe('menstrual');
    expect(classifyCycleDay(7, 21, 6)).toBe('ovulatory');
  });
});

describe('getCycleStatus', () => {
  const cycles = cyclesFrom('2026-08-01', [28, 28, 28]); // starts 08-01, 08-29, 09-26, 10-24

  it('returns null with no cycles or before the first period', () => {
    expect(getCycleStatus('2026-11-01', [], settings)).toBeNull();
    expect(getCycleStatus('2026-07-01', cycles, settings, '2026-11-01')).toBeNull();
  });

  it('computes day, phase and next period for the current cycle', () => {
    const s = getCycleStatus('2026-11-06', cycles, settings, '2026-11-06');
    expect(s).toMatchObject({
      cycleDay: 14,
      phase: 'ovulatory',
      cycleLength: 28,
      cycleStart: '2026-10-24',
      nextPeriodStart: '2026-11-21',
      daysUntilNextPeriod: 15,
      ovulationDate: '2026-11-06',
      isLate: false,
      predicted: false,
    });
  });

  it('marks logged period days', () => {
    expect(getCycleStatus('2026-10-26', cycles, settings, '2026-11-06')?.isLoggedPeriod).toBe(true);
    expect(getCycleStatus('2026-10-30', cycles, settings, '2026-11-06')?.isLoggedPeriod).toBe(false);
  });

  it('uses the real length for historic cycles', () => {
    const s = getCycleStatus('2026-09-10', cycles, settings, '2026-11-06');
    expect(s).toMatchObject({ cycleStart: '2026-08-29', cycleDay: 13, nextPeriodStart: '2026-09-26' });
  });

  it('flags a late period and treats it as luteal', () => {
    const s = getCycleStatus('2026-11-24', cycles, settings, '2026-11-24');
    expect(s?.isLate).toBe(true);
    expect(s?.phase).toBe('luteal');
    expect(s?.daysUntilNextPeriod).toBe(-3);
    expect(predictNextPeriod(cycles, settings, '2026-11-24')).toBe('2026-11-25');
  });

  it('projects future cycles', () => {
    const s = getCycleStatus('2026-11-22', cycles, settings, '2026-11-06');
    expect(s).toMatchObject({ cycleDay: 2, phase: 'menstrual', predicted: true, cycleStart: '2026-11-21' });
    expect(predictNextPeriod(cycles, settings, '2026-11-06')).toBe('2026-11-21');
  });

  it('treats an ongoing period (no end date) as a logged period', () => {
    const ongoing: CycleRecord[] = [{ id: 'x', startDate: '2026-11-25' }];
    const s = getCycleStatus('2026-11-27', ongoing, settings, '2026-11-27');
    expect(s).toMatchObject({ cycleDay: 3, phase: 'menstrual', isLoggedPeriod: true, nextPeriodStart: '2026-12-23' });
  });

  it('shows an extended late-period note only past 14 days late or cycle day 45', () => {
    const minorLate = getCycleStatus('2026-11-24', cycles, settings, '2026-11-24')!;
    expect(extendedLateNote(minorLate)).toBeNull();

    const longLate = getCycleStatus('2026-12-06', cycles, settings, '2026-12-06')!;
    expect(extendedLateNote(longLate)).toContain('low energy availability');
  });
});

describe('periodEditError', () => {
  const cycles = [
    { id: 'a', startDate: '2026-09-01', endDate: '2026-09-05' },
    { id: 'b', startDate: '2026-09-29', endDate: '2026-10-03' },
    { id: 'c', startDate: '2026-10-27' },
  ];
  const today = '2026-11-01';
  it('accepts a valid change', () => {
    expect(periodEditError(cycles, 'b', '2026-09-28', '2026-10-02', today)).toBeNull();
    expect(periodEditError(cycles, 'c', '2026-10-26', undefined, today)).toBeNull();
  });
  it('rejects overlaps, reversed dates, future dates and open older periods', () => {
    expect(periodEditError(cycles, 'b', '2026-09-04', '2026-09-08', today)).toMatch(/overlaps the period starting 01\/09\/2026/);
    expect(periodEditError(cycles, 'a', '2026-09-05', '2026-09-03', today)).toMatch(/before the start/);
    expect(periodEditError(cycles, 'c', '2026-11-05', undefined, today)).toMatch(/future/);
    expect(periodEditError(cycles, 'a', '2026-09-01', undefined, today)).toMatch(/most recent/);
    expect(periodEditError(cycles, 'a', '2026-09-29', '2026-09-30', today)).toMatch(/already starts/);
  });
});
