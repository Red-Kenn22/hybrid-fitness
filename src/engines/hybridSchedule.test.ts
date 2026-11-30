import { describe, expect, it } from 'vitest';
import type { RunSession, WorkoutLog } from '../types';
import { interferenceTip, isHardRunLog, isHardRunSession, isLowerStrengthDay, isLowerStrengthLog } from './hybridSchedule';

const log = (over: Partial<WorkoutLog>): WorkoutLog => ({
  id: 'w1',
  kind: 'strength',
  name: 'Upper A',
  status: 'completed',
  startedAt: 0,
  endedAt: 3_600_000,
  date: '2026-11-29',
  exerciseIds: [],
  exercises: [],
  totalVolumeKg: 3000,
  prs: [],
  updatedAt: 0,
  ...over,
});

const intervalRun: RunSession = {
  id: 'run-10k-w2s2',
  week: 2,
  name: 'Intervals',
  summary: '5 × 3 min at 5k effort',
  segments: [
    { label: 'Warm-up', intensity: 'easy', sec: 600 },
    { label: 'Rep 1', intensity: 'interval', sec: 180 },
    { label: 'Cool-down', intensity: 'easy', sec: 300 },
  ],
};

const easyRun: RunSession = {
  id: 'run-10k-w2s1',
  week: 2,
  name: 'Easy run',
  summary: '30 min conversational',
  segments: [{ label: 'Easy run', intensity: 'easy', sec: 1800 }],
};

describe('hybridSchedule', () => {
  it('identifies lower-body strength days and logs', () => {
    expect(isLowerStrengthDay({ name: 'Lower A', focus: 'Squat · RDL' })).toBe(true);
    expect(isLowerStrengthDay({ name: 'Upper A', focus: 'Bench · Row' })).toBe(false);
    expect(isLowerStrengthLog(log({ name: 'Custom', exerciseIds: ['back-squat', 'bench-press'] }))).toBe(true);
    expect(isLowerStrengthLog(log({ name: 'Upper A', exerciseIds: ['bench-press'] }))).toBe(false);
  });

  it('identifies hard/long running sessions and logs', () => {
    expect(isHardRunSession(intervalRun)).toBe(true);
    expect(isHardRunSession(easyRun)).toBe(false);
    expect(isHardRunLog(log({ kind: 'run', name: 'Easy run', run: { mode: 'gps', movingSec: 3000, distanceM: 9000, splits: [], pausedMs: 0 } }))).toBe(true);
    expect(isHardRunLog(log({ kind: 'run', name: 'Easy run', run: { mode: 'gps', movingSec: 1800, distanceM: 4500, splits: [], pausedMs: 0, rpe: 4 } }))).toBe(false);
  });

  it('flags lower-body strength right after a tough run', () => {
    const recent = [log({ kind: 'run', date: '2026-11-28', name: 'Long run', run: { mode: 'gps', movingSec: 3600, distanceM: 10_000, splits: [], pausedMs: 0 } })];
    const tip = interferenceTip({ date: '2026-11-29', recent, nextStrength: { name: 'Lower A', focus: 'Squat · RDL' } });
    expect(tip).toContain('tough run');
    expect(interferenceTip({ date: '2026-11-29', recent, nextStrength: { name: 'Upper A', focus: 'Bench · Row' } })).toBeNull();
  });

  it('flags intervals/long run right after heavy lower-body strength', () => {
    const recent = [log({ kind: 'strength', date: '2026-11-28', name: 'Lower A', exerciseIds: ['back-squat'] })];
    expect(interferenceTip({ date: '2026-11-29', recent, nextRun: intervalRun })).toContain('Heavy legs');
    expect(interferenceTip({ date: '2026-11-29', recent, nextRun: easyRun })).toBeNull();
  });

  it('gives a fuelling reminder on same-day double sessions', () => {
    const recent = [
      log({ id: 'a', kind: 'strength', date: '2026-11-29', name: 'Upper A' }),
      log({ id: 'b', kind: 'run', date: '2026-11-29', name: 'Easy run', run: { mode: 'gps', movingSec: 1800, distanceM: 5000, splits: [], pausedMs: 0 } }),
    ];
    expect(interferenceTip({ date: '2026-11-29', recent })).toContain('Double session day');
  });
});
