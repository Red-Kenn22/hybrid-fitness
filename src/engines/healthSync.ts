import type { CyclePhase, DailyLog, HealthDay, WorkoutLog } from '../types';
import { addDays, toDateKey } from './dates';

/**
 * Turning Health Connect data (steps, sleep, resting heart rate, weight, watch workouts)
 * into per-day summaries and run logs. Pure functions with plain input shapes so they are
 * testable without the native plugin.
 */

export interface TimedValue {
  startDate: string;
  endDate: string;
  value: number;
}

export interface SleepSession extends TimedValue {
  /** Session minutes (used when there are no stages). */
  value: number;
  stages?: { stage: string; startDate: string; endDate: string; durationMinutes: number }[];
}

export interface WatchWorkout {
  workoutType: string;
  /** Seconds. */
  duration: number;
  totalDistance?: number;
  startDate: string;
  endDate: string;
  sourceName?: string;
  platformId?: string;
}

export const localDay = (iso: string) => toDateKey(new Date(iso));

/** Daily step buckets → { date: steps } (bucket start decides the day). */
export function stepsByDay(buckets: readonly TimedValue[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const b of buckets) {
    const d = localDay(b.startDate);
    out[d] = (out[d] ?? 0) + Math.round(b.value);
  }
  return out;
}

const AWAKE = new Set(['awake', 'inBed', 'outOfBed']);

/**
 * Duration of a sleep stage in exact fractional minutes.
 * `@capgo/capacitor-health` computes `durationMinutes` with Java `Duration.toMinutes()`, which
 * floors to whole minutes and turns 30-second epochs (e.g. Pixel Watch / Fitbit) into 0.
 * Computing from `startDate`/`endDate` preserves sub-minute stages accurately.
 */
function stageMinutes(st: NonNullable<SleepSession['stages']>[number]): number {
  const s = Date.parse(st.startDate);
  const e = Date.parse(st.endDate);
  if (Number.isFinite(s) && Number.isFinite(e) && e > s) return (e - s) / 60_000;
  return st.durationMinutes > 0 ? st.durationMinutes : 0;
}

/**
 * Sleep per night, credited to the day you woke up. With stage data, awake/in-bed stages
 * don't count; otherwise the session length is used. Overlapping sessions from multiple
 * apps are deduplicated, naps add to total minutes, and sleepStart/sleepEnd reflect the
 * main (longest) sleep window rather than stretching across an afternoon nap.
 */
export function sleepByDay(sessions: readonly SleepSession[]): Record<string, { sleepMin: number; sleepStart: string; sleepEnd: string }> {
  type Entry = { startMs: number; endMs: number; startDate: string; endDate: string; asleep: number; hasStages: boolean };
  const byDay = new Map<string, Entry[]>();
  for (const s of sessions) {
    const startMs = Date.parse(s.startDate);
    const endMs = Date.parse(s.endDate);
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) continue;
    const sessionMin = s.value > 0 ? s.value : (endMs - startMs) / 60_000;
    let asleep: number;
    if (s.stages?.length) {
      let asleepStageMin = 0;
      let awakeStageMin = 0;
      let hasAsleepStage = false;
      for (const st of s.stages) {
        const m = stageMinutes(st);
        if (AWAKE.has(st.stage)) {
          awakeStageMin += m;
        } else {
          hasAsleepStage = true;
          asleepStageMin += m;
        }
      }
      // Sum sleep stages when present; if a watch only wrote `awake` interrupts, subtract them from the session.
      asleep = hasAsleepStage ? asleepStageMin : Math.max(0, sessionMin - awakeStageMin);
    } else {
      asleep = sessionMin;
    }
    if (!(asleep > 0)) continue;
    const d = localDay(s.endDate);
    const list = byDay.get(d) ?? [];
    list.push({ startMs, endMs, startDate: s.startDate, endDate: s.endDate, asleep, hasStages: !!s.stages?.length });
    byDay.set(d, list);
  }

  const out: Record<string, { sleepMin: number; sleepStart: string; sleepEnd: string }> = {};
  for (const [d, list] of byDay) {
    // Prefer staged sessions and longer primary sleep when deduplicating overlapping sources.
    list.sort((a, b) => Number(b.hasStages) - Number(a.hasStages) || b.asleep - a.asleep);
    const accepted: Entry[] = [];
    let total = 0;
    let main: Entry | null = null;
    for (const s of list) {
      const span = s.endMs - s.startMs;
      let overlap = 0;
      for (const a of accepted) {
        const o = Math.min(s.endMs, a.endMs) - Math.max(s.startMs, a.startMs);
        if (o > 0) overlap += o;
      }
      const overlapFrac = Math.min(1, overlap / span);
      if (overlapFrac >= 0.5) continue;
      accepted.push(s);
      const credited = Math.round(s.asleep * (1 - overlapFrac));
      total += credited;
      if (!main || s.asleep > main.asleep) main = s;
    }
    if (main && total > 0) {
      out[d] = { sleepMin: total, sleepStart: main.startDate, sleepEnd: main.endDate };
    }
  }
  return out;
}

/** Average per day (resting heart rate). */
export function averageByDay(samples: readonly TimedValue[]): Record<string, number> {
  const sums: Record<string, { t: number; n: number }> = {};
  for (const s of samples) {
    const d = localDay(s.startDate);
    sums[d] = { t: (sums[d]?.t ?? 0) + s.value, n: (sums[d]?.n ?? 0) + 1 };
  }
  return Object.fromEntries(Object.entries(sums).map(([d, { t, n }]) => [d, Math.round(t / n)]));
}

/** Latest reading per day (weight). */
export function latestByDay(samples: readonly TimedValue[]): Record<string, number> {
  const out: Record<string, { v: number; at: string }> = {};
  for (const s of samples) {
    const d = localDay(s.startDate);
    if (!out[d] || s.startDate > out[d].at) out[d] = { v: s.value, at: s.startDate };
  }
  return Object.fromEntries(Object.entries(out).map(([d, { v }]) => [d, Math.round(v * 10) / 10]));
}

export interface HealthDayInput {
  steps?: number;
  sleepMin?: number;
  sleepStart?: string;
  sleepEnd?: string;
  restingHr?: number;
  weightKg?: number;
}

/**
 * Apply a synced day to a log. Health data lives in `log.health`; scale weight only fills
 * `metrics.weightKg` when you haven't weighed in yourself. Returns null if nothing changed.
 */
export function mergeHealthDay(log: DailyLog, input: HealthDayInput, now = Date.now()): DailyLog | null {
  const { weightKg, ...rest } = input;
  const prev = log.health;
  const nextHealth: HealthDay = { ...prev, ...stripUndefined(rest), syncedAt: now };
  let changed = (Object.keys(rest) as (keyof typeof rest)[]).some((k) => rest[k] !== undefined && prev?.[k] !== rest[k]);
  const metrics = { ...log.metrics };
  if (weightKg !== undefined && (metrics.weightKg === undefined || metrics.weightFromHealth) && metrics.weightKg !== weightKg) {
    metrics.weightKg = weightKg;
    metrics.weightFromHealth = true;
    changed = true;
  }
  return changed ? { ...log, metrics, health: nextHealth } : null;
}

function stripUndefined<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
}

/** Steps to show: what you typed wins over the watch. */
export const effectiveSteps = (log: Pick<DailyLog, 'metrics' | 'health'>) => log.metrics.steps ?? log.health?.steps;

/* ───────────────────────── Watch runs ───────────────────────── */

const RUN_TYPES = new Set(['running', 'runningTreadmill', 'trackAndField', 'wheelchairRunPace']);
export const isRunWorkout = (w: Pick<WatchWorkout, 'workoutType'>) => RUN_TYPES.has(w.workoutType);

/** Find an in-app run starting within 10 minutes of a watch workout (for dedupe / HR merge). */
export function findOverlappingAppRun<T extends Pick<WorkoutLog, 'startedAt' | 'run'>>(w: WatchWorkout, runs: readonly T[]): T | undefined {
  const t = Date.parse(w.startDate);
  return runs.find((r) => !r.run?.imported && Math.abs(r.startedAt - t) <= 10 * 60_000);
}

/** A watch run that matches one you tracked in the app (starts within 10 minutes) is skipped. */
export function overlapsAppRun(w: WatchWorkout, runs: readonly Pick<WorkoutLog, 'startedAt' | 'run'>[]): boolean {
  return Boolean(findOverlappingAppRun(w, runs));
}

export function hrStats(samples: readonly { value: number }[]): { avg: number; max: number } | null {
  if (!samples.length) return null;
  const vals = samples.map((s) => s.value).filter((v) => v > 30 && v < 230);
  if (!vals.length) return null;
  return { avg: Math.round(vals.reduce((a, b) => a + b, 0) / vals.length), max: Math.round(Math.max(...vals)) };
}

/** Stable id so re-syncing updates the same imported run instead of duplicating it. */
export const importedRunId = (w: WatchWorkout) => `hc_${(w.platformId ?? `${w.startDate}`).replace(/[^A-Za-z0-9_-]/g, '')}`;

export function runFromWorkout(w: WatchWorkout, opts: { hr?: { avg: number; max: number } | null; cycle?: { phase: CyclePhase; day: number } | null; now?: number } = {}): WorkoutLog {
  const startedAt = Date.parse(w.startDate);
  const endedAt = Date.parse(w.endDate);
  const movingSec = Math.round(w.duration || (endedAt - startedAt) / 1000);
  const log: WorkoutLog = {
    id: importedRunId(w),
    kind: 'run',
    name: w.workoutType === 'runningTreadmill' ? 'Treadmill run (watch)' : 'Run (watch)',
    status: 'completed',
    startedAt,
    endedAt,
    date: localDay(w.startDate),
    exerciseIds: [],
    exercises: [],
    totalVolumeKg: 0,
    prs: [],
    updatedAt: opts.now ?? Date.now(),
    run: {
      mode: w.workoutType === 'runningTreadmill' ? 'treadmill' : 'gps',
      movingSec,
      distanceM: Math.round(w.totalDistance ?? 0),
      splits: [],
      pausedMs: 0,
      imported: { source: 'healthConnect', ...(w.sourceName ? { app: w.sourceName } : {}), ...(w.platformId ? { platformId: w.platformId } : {}) },
    },
  };
  if (opts.hr) {
    log.run!.avgHr = opts.hr.avg;
    log.run!.maxHr = opts.hr.max;
  }
  if (opts.cycle) {
    log.cyclePhase = opts.cycle.phase;
    log.cycleDay = opts.cycle.day;
  }
  return log;
}

/* ───────────────────────── Readiness ───────────────────────── */

export interface Readiness {
  tone: 'good' | 'easy' | 'unknown';
  title: string;
  detail: string;
  sleepMin?: number;
  restingHr?: number;
  baselineHr?: number;
}

/**
 * A simple, non-medical cue from sleep (last night + multi-night debt) and this morning's
 * resting heart rate against your own 14-day baseline. Accounts for the normal +2–5 bpm
 * luteal-phase resting HR rise when cycle tracking is enabled.
 */
export function readiness(
  logs: readonly Pick<DailyLog, 'date' | 'health'>[],
  today: string,
  opts?: { cyclePhase?: CyclePhase | null },
): Readiness {
  const byDate = new Map(logs.map((l) => [l.date, l.health]));
  const h = byDate.get(today);
  const baselineVals: number[] = [];
  for (let i = 1; i <= 14; i++) {
    const v = byDate.get(addDays(today, -i))?.restingHr;
    if (v) baselineVals.push(v);
  }
  const baselineHr = baselineVals.length >= 4 ? Math.round(baselineVals.reduce((a, b) => a + b, 0) / baselineVals.length) : undefined;
  const sleepMin = h?.sleepMin;
  const restingHr = h?.restingHr;
  if (sleepMin === undefined && restingHr === undefined) {
    return { tone: 'unknown', title: 'No watch data yet today', detail: 'Sync after your watch has uploaded last night’s sleep.' };
  }

  // Rolling sleep debt: 3+ of the last 4 nights averaging under 6h 30m.
  const recentSleep: number[] = [];
  for (let i = 0; i < 4; i++) {
    const s = byDate.get(addDays(today, -i))?.sleepMin;
    if (s !== undefined) recentSleep.push(s);
  }
  const avgRecentSleep = recentSleep.length >= 3 ? Math.round(recentSleep.reduce((a, b) => a + b, 0) / recentSleep.length) : undefined;

  const reasons: string[] = [];
  if (sleepMin !== undefined && sleepMin < 360) {
    reasons.push(`${fmtSleep(sleepMin)} sleep`);
  } else if (avgRecentSleep !== undefined && avgRecentSleep < 390) {
    reasons.push(`averaging ${fmtSleep(avgRecentSleep)} sleep over the last ${recentSleep.length} nights`);
  }

  const luteal = opts?.cyclePhase === 'luteal';
  const hrDelta = restingHr !== undefined && baselineHr !== undefined ? restingHr - baselineHr : undefined;
  const hrThreshold = luteal ? 8 : 5;
  if (hrDelta !== undefined && hrDelta >= hrThreshold) {
    reasons.push(`resting HR ${hrDelta} bpm above your usual`);
  }

  const base = { sleepMin, restingHr, baselineHr };
  if (reasons.length) {
    return {
      tone: 'easy',
      title: 'Consider an easier session',
      detail: `${capitalise(reasons.join(' and '))}. Lighter weights, easy pace, or extra rest are all fine today.`,
      ...base,
    };
  }
  if (luteal && hrDelta !== undefined && hrDelta >= 3) {
    return {
      tone: 'good',
      title: 'Good to go',
      detail: `Resting HR is +${hrDelta} bpm above your 14-day average — normal during the luteal phase. Train by feel.`,
      ...base,
    };
  }
  return { tone: 'good', title: 'Good to go', detail: 'Sleep and resting heart rate look normal for you.', ...base };
}

export const fmtSleep = (min: number) => `${Math.floor(min / 60)}h ${String(Math.round(min % 60)).padStart(2, '0')}m`;
const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
