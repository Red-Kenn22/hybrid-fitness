import { describe, expect, it } from 'vitest';
import type { LoggedExercise, LoggedSet, WorkoutLog } from '../types';
import {
  bestSet,
  detectPRs,
  epley1RM,
  formatSets,
  incrementFor,
  recomputeLiftBest,
  roundToIncrement,
  sessionVolumeKg,
  suggestNext,
  volumeKg,
} from './overload';

const s = (weightKg: number | undefined, reps: number, extra: Partial<LoggedSet> = {}): LoggedSet => ({
  ...(weightKg !== undefined ? { weightKg } : {}),
  reps,
  done: true,
  ...extra,
});

describe('epley1RM', () => {
  it('matches weight × (1 + reps/30)', () => {
    expect(epley1RM(100, 10)).toBeCloseTo(133.33, 2);
    expect(epley1RM(60, 5)).toBeCloseTo(70, 5);
  });

  it('returns the weight for a single and 0 for empty sets', () => {
    expect(epley1RM(140, 1)).toBe(140);
    expect(epley1RM(0, 10)).toBe(0);
    expect(epley1RM(100, 0)).toBe(0);
  });
});

describe('working sets, best set and volume', () => {
  const sets = [s(40, 10, { warmup: true }), s(80, 8), s(80, 7), s(85, 5), s(90, 3, { done: false })];

  it('ignores warm-ups and unticked sets', () => {
    expect(volumeKg(sets)).toBe(80 * 8 + 80 * 7 + 85 * 5);
  });

  it('picks the highest-e1RM set', () => {
    // 80×8 = 101.3, 80×7 = 98.7, 85×5 = 99.2
    expect(bestSet(sets)).toEqual({ weightKg: 80, reps: 8, e1rmKg: 101.3 });
  });

  it('sums volume across exercises', () => {
    const ex: LoggedExercise[] = [
      { key: 'a', exerciseId: 'bench-press', sets: [s(60, 10)] },
      { key: 'b', exerciseId: 'push-up', sets: [s(undefined, 20)] },
    ];
    expect(sessionVolumeKg(ex)).toBe(600);
  });
});

describe('detectPRs and recomputeLiftBest', () => {
  const session: LoggedExercise[] = [
    { key: 'a', exerciseId: 'bench-press', sets: [s(80, 8)] }, // e1RM 101.3
    { key: 'b', exerciseId: 'barbell-row', sets: [s(60, 8)] }, // 76
    { key: 'c', exerciseId: 'back-squat', sets: [s(100, 5)] }, // 116.7
  ];

  it('flags exercises that beat their previous best', () => {
    const prev = new Map([
      ['bench-press', 100],
      ['barbell-row', 80],
    ]);
    expect(detectPRs(session, prev)).toEqual([{ exerciseId: 'bench-press', e1rmKg: 101.3, weightKg: 80, reps: 8 }]);
  });

  it('does not count a first-ever session as a PR', () => {
    expect(detectPRs(session, new Map())).toEqual([]);
  });

  it('uses the best of repeated exercises in one session', () => {
    const repeated: LoggedExercise[] = [
      { key: 'a', exerciseId: 'bench-press', sets: [s(70, 5)] },
      { key: 'b', exerciseId: 'bench-press', sets: [s(85, 6)] }, // 102
    ];
    expect(detectPRs(repeated, new Map([['bench-press', 100]]))[0]?.e1rmKg).toBe(102);
  });

  it('recomputes the best e1RM across completed workouts after deletion', () => {
    const mkLog = (id: string, date: string, weight: number, status: WorkoutLog['status'] = 'completed'): WorkoutLog => ({
      id,
      kind: 'strength',
      name: 'Upper',
      status,
      startedAt: 0,
      date,
      exerciseIds: ['bench-press'],
      exercises: [{ key: 'k', exerciseId: 'bench-press', sets: [s(weight, 5)] }],
      totalVolumeKg: weight * 5,
      prs: [],
      updatedAt: 0,
    });
    const best = recomputeLiftBest('bench-press', [
      mkLog('1', '2026-11-01', 60),
      mkLog('2', '2026-11-08', 65),
      mkLog('3', '2026-11-10', 100, 'active'), // ignored
    ]);
    expect(best).toEqual({ weightKg: 65, reps: 5, e1rmKg: 75.8, date: '2026-11-08' });
    expect(recomputeLiftBest('bench-press', [])).toBeNull();
  });
});

describe('increments and rounding', () => {
  const settings = { barbellIncrementKg: 2.5, dumbbellIncrementKg: 2 };

  it('maps equipment to increments', () => {
    expect(incrementFor('barbell', settings)).toBe(2.5);
    expect(incrementFor('kettlebell', settings)).toBe(2);
    expect(incrementFor('cable', settings)).toBe(2.5);
    expect(incrementFor('machine', settings)).toBe(5);
    expect(incrementFor('bodyweight', settings)).toBe(0);
  });

  it('rounds to loadable weights', () => {
    expect(roundToIncrement(61.3, 2.5)).toBe(62.5);
    expect(roundToIncrement(57, 2)).toBe(58);
    expect(roundToIncrement(57.25, 0)).toBe(57.3);
  });
});

describe('suggestNext (double progression)', () => {
  const rx = { repMin: 6, repMax: 8 };

  it('adds an increment when every set hit the top of the range', () => {
    expect(suggestNext(rx, [s(60, 8), s(60, 8), s(60, 9)], 2.5)).toEqual({
      kind: 'increase',
      weightKg: 62.5,
      targetReps: 6,
      label: 'Try 62.5 kg × 6',
    });
  });

  it('holds weight when top reps were ground out above target RPE', () => {
    const res = suggestNext(rx, [s(60, 8), s(60, 8), s(60, 8, { rpe: 10 })], 2.5, { targetRpe: 8 });
    expect(res).toMatchObject({ kind: 'repeat', weightKg: 60, targetReps: 8 });
    expect(res.label).toContain('RPE ≤ 8');
  });

  it('still increases weight when logged RPE is on target', () => {
    const res = suggestNext(rx, [s(60, 8), s(60, 8), s(60, 8, { rpe: 8 })], 2.5, { targetRpe: 8 });
    expect(res).toMatchObject({ kind: 'increase', weightKg: 62.5, targetReps: 6 });
  });

  it('repeats the weight and adds a rep when within range', () => {
    expect(suggestNext(rx, [s(60, 8), s(60, 7), s(60, 6)], 2.5)).toMatchObject({ kind: 'repeat', weightKg: 60, targetReps: 7 });
  });

  it('only progresses when all sets were at the top weight', () => {
    expect(suggestNext(rx, [s(62.5, 8), s(60, 8)], 2.5).kind).toBe('repeat');
  });

  it('drops ~10% when every set missed the bottom of the range', () => {
    expect(suggestNext(rx, [s(60, 5), s(60, 4)], 2.5)).toMatchObject({ kind: 'decrease', weightKg: 55 });
  });

  it('progresses reps for bodyweight work and load for weighted bodyweight work', () => {
    expect(suggestNext({ repMin: 8, repMax: 12 }, [s(undefined, 10), s(undefined, 9)], 0)).toMatchObject({ kind: 'reps', targetReps: 10 });
    expect(suggestNext({ repMin: 8, repMax: 12 }, [s(undefined, 12), s(undefined, 12)], 0).label).toMatch(/add load/);
    expect(suggestNext({ repMin: 6, repMax: 10 }, [s(10, 10), s(10, 10)], 0)).toMatchObject({
      kind: 'increase',
      weightKg: 12.5,
      targetReps: 6,
    });
  });

  it('uses seconds and 5 s steps for time-mode exercises', () => {
    expect(suggestNext({ repMin: 30, repMax: 45 }, [], 0, { mode: 'time' })).toMatchObject({
      kind: 'none',
      label: 'Aim for 30–45 s',
    });
    expect(suggestNext({ repMin: 30, repMax: 45 }, [s(undefined, 35), s(undefined, 30)], 0, { mode: 'time' })).toMatchObject({
      kind: 'reps',
      targetReps: 35,
      label: 'Aim for 35 s per set',
    });
    expect(suggestNext({ repMin: 30, repMax: 45 }, [s(undefined, 45), s(undefined, 45)], 0, { mode: 'time' }).label).toContain('45 s+');
  });

  it('gives the rep range when there is no history', () => {
    expect(suggestNext(rx, [], 2.5)).toMatchObject({ kind: 'none', label: 'Aim for 6–8 reps' });
  });
});

describe('formatSets', () => {
  it('summarises like "65 kg × 8, 8, 7"', () => {
    expect(formatSets([s(65, 8), s(65, 8), s(65, 7)])).toBe('65 kg × 8, 8, 7');
    expect(formatSets([s(60, 8), s(62.5, 6)])).toBe('60×8, 62.5×6');
    expect(formatSets([s(undefined, 45)], 'time')).toBe('45s');
    expect(formatSets([])).toBe('');
  });
});
