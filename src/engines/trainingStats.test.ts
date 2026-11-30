import { describe, expect, it } from 'vitest';
import type { WorkoutLog } from '../types';
import { e1rmSeries, rpeByPhase, sessionRpe, topLifts, weeklyTotals, weekStart } from './trainingStats';

const base = (over: Partial<WorkoutLog>): WorkoutLog => ({
  id: Math.random().toString(36),
  kind: 'strength',
  name: 'x',
  status: 'completed',
  startedAt: 0,
  endedAt: 3_600_000,
  date: '2026-11-23',
  exerciseIds: [],
  exercises: [],
  totalVolumeKg: 0,
  prs: [],
  updatedAt: 0,
  ...over,
});

const squat = (date: string, weightKg: number, reps: number, rpe?: number): WorkoutLog =>
  base({
    date,
    totalVolumeKg: weightKg * reps * 3,
    exercises: [{ key: 'a', exerciseId: 'back-squat', sets: [{ weightKg, reps, done: true, rpe }, { weightKg: 20, reps: 10, done: true, warmup: true }] }],
  });

describe('weekStart', () => {
  it('returns the Monday', () => {
    expect(weekStart('2026-11-29')).toBe('2026-11-23'); // Sunday
    expect(weekStart('2026-11-23')).toBe('2026-11-23'); // Monday
    expect(weekStart('2026-11-25')).toBe('2026-11-23');
  });
});

describe('weeklyTotals', () => {
  it('buckets volume, km, sessions and minutes, keeping empty weeks', () => {
    const logs = [
      squat('2026-11-24', 100, 5),
      base({ kind: 'run', date: '2026-11-26', run: { mode: 'gps', movingSec: 1800, distanceM: 5230, splits: [], pausedMs: 0 } }),
      base({ kind: 'yoga', date: '2026-11-10', yoga: { minutes: 20 } }),
      base({ status: 'active', date: '2026-11-25', totalVolumeKg: 999 }),
    ];
    const rows = weeklyTotals(logs, '2026-11-09', '2026-11-29');
    expect(rows.map((r) => r.week)).toEqual(['2026-11-09', '2026-11-16', '2026-11-23']);
    expect(rows[2]).toEqual({ week: '2026-11-23', volumeKg: 1500, runKm: 5.2, sessions: 2, minutes: 90 });
    expect(rows[1]!.sessions).toBe(0);
    expect(rows[0]!.minutes).toBe(20);
  });
});

describe('lift stats', () => {
  const logs = [squat('2026-11-01', 80, 8), squat('2026-11-08', 85, 6), base({ date: '2026-11-09', exercises: [{ key: 'b', exerciseId: 'plank', sets: [{ reps: 60, done: true }] }] })];
  it('tracks best e1RM per session, ignoring warm-ups', () => {
    const s = e1rmSeries(logs, 'back-squat');
    expect(s.map((p) => p.e1rmKg)).toEqual([101.3, 102]);
    expect(s[0]).toMatchObject({ weightKg: 80, reps: 8, date: '2026-11-01' });
  });
  it('ranks weighted lifts only', () => {
    expect(topLifts(logs)).toEqual(['back-squat']);
  });
});

describe('effort by cycle phase', () => {
  it('averages run RPE and strength set RPE per phase', () => {
    const logs = [
      { ...squat('2026-11-01', 80, 8, 8), cyclePhase: 'luteal' as const },
      base({ kind: 'run', cyclePhase: 'luteal', run: { mode: 'gps', movingSec: 1, distanceM: 1, splits: [], pausedMs: 0, rpe: 6 } }),
      { ...squat('2026-11-02', 80, 8), cyclePhase: 'follicular' as const },
    ];
    expect(sessionRpe(logs[0]!)).toBe(8);
    const r = rpeByPhase(logs);
    expect(r.find((p) => p.phase === 'luteal')).toEqual({ phase: 'luteal', avgRpe: 7, sessions: 2 });
    expect(r.find((p) => p.phase === 'follicular')).toEqual({ phase: 'follicular', avgRpe: null, sessions: 0 });
    expect(rpeByPhase(logs, 'strength').find((p) => p.phase === 'luteal')).toEqual({ phase: 'luteal', avgRpe: 8, sessions: 1 });
    expect(rpeByPhase(logs, 'run').find((p) => p.phase === 'luteal')).toEqual({ phase: 'luteal', avgRpe: 6, sessions: 1 });
  });
});
