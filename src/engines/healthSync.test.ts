import { describe, expect, it } from 'vitest';
import { emptyLog } from '../lib/dailyLog';
import type { DailyLog } from '../types';
import { addDays } from './dates';
import {
  averageByDay,
  effectiveSteps,
  hrStats,
  importedRunId,
  isRunWorkout,
  latestByDay,
  mergeHealthDay,
  overlapsAppRun,
  readiness,
  runFromWorkout,
  sleepByDay,
  stepsByDay,
} from './healthSync';

// Local-time ISO strings (no Z) so day keys are timezone-independent in tests.
const at = (d: string, hm: string) => new Date(`${d}T${hm}:00`).toISOString();

describe('daily summaries', () => {
  it('buckets steps by local day', () => {
    expect(stepsByDay([{ startDate: at('2026-11-28', '00:00'), endDate: at('2026-11-29', '00:00'), value: 8123.4 }])).toEqual({ '2026-11-28': 8123 });
  });

  it('credits sleep to the wake-up day, deduplicates overlaps, and keeps main sleep window with naps', () => {
    const nights = sleepByDay([
      {
        startDate: at('2026-11-28', '23:10'),
        endDate: at('2026-11-29', '06:50'),
        value: 460,
        stages: [
          { stage: 'light', startDate: at('2026-11-28', '23:10'), endDate: at('2026-11-29', '02:00'), durationMinutes: 170 },
          { stage: 'awake', startDate: at('2026-11-29', '02:00'), endDate: at('2026-11-29', '02:20'), durationMinutes: 20 },
          { stage: 'deep', startDate: at('2026-11-29', '02:20'), endDate: at('2026-11-29', '06:50'), durationMinutes: 270 },
        ],
      },
      // Duplicate sleep entry from a second app covering the same night — must not double-count.
      { startDate: at('2026-11-28', '23:15'), endDate: at('2026-11-29', '06:45'), value: 450 },
      // Afternoon nap adds to total minutes without stretching overnight sleepEnd to 14:30.
      { startDate: at('2026-11-29', '14:00'), endDate: at('2026-11-29', '14:30'), value: 30 },
    ]);
    expect(nights['2026-11-29']).toEqual({ sleepMin: 470, sleepStart: at('2026-11-28', '23:10'), sleepEnd: at('2026-11-29', '06:50') });
  });

  it('preserves 30-second sleep stage epochs whose integer durationMinutes is 0', () => {
    const startMs = Date.parse(at('2026-11-28', '23:00'));
    // 840 × 30s epochs = 420 min asleep, plus 40 × 30s awake epochs = 20 min awake (all durationMinutes: 0).
    const stages = Array.from({ length: 880 }, (_, i) => ({
      stage: i < 40 ? 'awake' : i % 3 === 0 ? 'deep' : 'light',
      startDate: new Date(startMs + i * 30_000).toISOString(),
      endDate: new Date(startMs + (i + 1) * 30_000).toISOString(),
      durationMinutes: 0,
    }));
    const nights = sleepByDay([
      { startDate: new Date(startMs).toISOString(), endDate: new Date(startMs + 880 * 30_000).toISOString(), value: 440, stages },
    ]);
    expect(nights['2026-11-29']?.sleepMin).toBe(420);
  });

  it('subtracts awake-only stages from session length instead of dropping the night', () => {
    const nights = sleepByDay([
      {
        startDate: at('2026-11-28', '23:00'),
        endDate: at('2026-11-29', '07:00'),
        value: 480,
        stages: [{ stage: 'awake', startDate: at('2026-11-29', '03:00'), endDate: at('2026-11-29', '03:25'), durationMinutes: 25 }],
      },
      // Purely awake session should still be ignored.
      {
        startDate: at('2026-11-29', '13:00'),
        endDate: at('2026-11-29', '13:30'),
        value: 30,
        stages: [{ stage: 'awake', startDate: at('2026-11-29', '13:00'), endDate: at('2026-11-29', '13:30'), durationMinutes: 30 }],
      },
    ]);
    expect(nights['2026-11-29']?.sleepMin).toBe(455);
  });

  it('averages resting HR and keeps the latest weight per day', () => {
    expect(averageByDay([{ startDate: at('2026-11-29', '07:00'), endDate: at('2026-11-29', '07:00'), value: 52 }, { startDate: at('2026-11-29', '19:00'), endDate: at('2026-11-29', '19:00'), value: 55 }])).toEqual({ '2026-11-29': 54 });
    expect(latestByDay([{ startDate: at('2026-11-29', '07:00'), endDate: at('2026-11-29', '07:00'), value: 70.04 }, { startDate: at('2026-11-29', '08:00'), endDate: at('2026-11-29', '08:00'), value: 69.86 }])).toEqual({ '2026-11-29': 69.9 });
  });
});

describe('mergeHealthDay', () => {
  const base = (metrics: DailyLog['metrics'] = {}): DailyLog => ({ ...emptyLog('2026-11-29'), metrics });

  it('stores health data apart from what you typed', () => {
    const next = mergeHealthDay(base({ steps: 5000 }), { steps: 9000, sleepMin: 420 }, 1)!;
    expect(next.health).toEqual({ steps: 9000, sleepMin: 420, syncedAt: 1 });
    expect(next.metrics.steps).toBe(5000);
    expect(effectiveSteps(next)).toBe(5000);
    expect(effectiveSteps({ metrics: {}, health: next.health })).toBe(9000);
  });

  it('fills weight only when you have not weighed in, and updates its own value', () => {
    expect(mergeHealthDay(base({ weightKg: 70 }), { weightKg: 69 })?.metrics.weightKg ?? 70).toBe(70);
    const filled = mergeHealthDay(base(), { weightKg: 69.5 })!;
    expect(filled.metrics).toEqual({ weightKg: 69.5, weightFromHealth: true });
    expect(mergeHealthDay(filled, { weightKg: 69.2 })!.metrics.weightKg).toBe(69.2);
  });

  it('reports no change when nothing is new', () => {
    const once = mergeHealthDay(base(), { steps: 100 }, 1)!;
    expect(mergeHealthDay(once, { steps: 100 }, 2)).toBeNull();
    expect(mergeHealthDay(base(), {})).toBeNull();
  });
});

describe('watch runs', () => {
  const w = { workoutType: 'running', duration: 1800, totalDistance: 5123.4, startDate: at('2026-11-29', '07:00'), endDate: at('2026-11-29', '07:32'), sourceName: 'Fitbit', platformId: 'abc-123' };

  it('converts a watch run with a stable id and heart rate', () => {
    const log = runFromWorkout(w, { hr: hrStats([{ value: 140 }, { value: 160 }, { value: 250 }]), now: 5 });
    expect(log).toMatchObject({ id: 'hc_abc-123', kind: 'run', status: 'completed', date: '2026-11-29', name: 'Run (watch)' });
    expect(log.run).toMatchObject({ movingSec: 1800, distanceM: 5123, avgHr: 150, maxHr: 160, imported: { source: 'healthConnect', app: 'Fitbit' } });
    expect(importedRunId({ ...w, platformId: 'a/b:c' })).toBe('hc_abc');
  });

  it('only imports runs, and skips ones you tracked in the app', () => {
    expect(isRunWorkout(w)).toBe(true);
    expect(isRunWorkout({ workoutType: 'weightlifting' })).toBe(false);
    const appRun = { startedAt: Date.parse(at('2026-11-29', '07:04')), run: { mode: 'gps' as const, movingSec: 1, distanceM: 1, splits: [], pausedMs: 0 } };
    expect(overlapsAppRun(w, [appRun])).toBe(true);
    expect(overlapsAppRun(w, [{ ...appRun, startedAt: Date.parse(at('2026-11-29', '09:00')) }])).toBe(false);
  });
});

describe('readiness', () => {
  const today = '2026-11-29';
  const history = Array.from({ length: 10 }, (_, i) => ({ date: addDays(today, -(i + 1)), health: { restingHr: 52, sleepMin: 450, syncedAt: 1 } }));

  it('is unknown without data', () => {
    expect(readiness(history, today).tone).toBe('unknown');
  });
  it('suggests an easier day after short sleep or a raised resting HR', () => {
    const r = readiness([...history, { date: today, health: { restingHr: 59, sleepMin: 330, syncedAt: 1 } }], today);
    expect(r.tone).toBe('easy');
    expect(r.detail).toContain('5h 30m sleep');
    expect(r.detail).toContain('7 bpm above');
    expect(r.baselineHr).toBe(52);
  });
  it('catches chronic multi-night sleep debt even when last night was over 6h', () => {
    const shortNights = [0, 1, 2, 3].map((i) => ({ date: addDays(today, -i), health: { restingHr: 52, sleepMin: 365, syncedAt: 1 } }));
    const r = readiness([...history.slice(3), ...shortNights], today);
    expect(r.tone).toBe('easy');
    expect(r.detail).toContain('Averaging 6h 05m');
  });
  it('accounts for normal luteal-phase resting HR rise instead of false fatigue alerts', () => {
    const logs = [...history, { date: today, health: { restingHr: 57, sleepMin: 440, syncedAt: 1 } }];
    expect(readiness(logs, today).tone).toBe('easy');
    const luteal = readiness(logs, today, { cyclePhase: 'luteal' });
    expect(luteal.tone).toBe('good');
    expect(luteal.detail).toContain('luteal phase');
  });
  it('is good when both look normal', () => {
    expect(readiness([...history, { date: today, health: { restingHr: 53, sleepMin: 440, syncedAt: 1 } }], today).tone).toBe('good');
  });
});
