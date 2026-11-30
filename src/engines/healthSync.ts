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
 * Sleep per night, credited to the day you woke up. With stage data, awake/in-bed stages
 * don't count; otherwise the session length is used. Naps on the same day add up.
 */
export function sleepByDay(sessions: readonly SleepSession[]): Record<string, { sleepMin: number; sleepStart: string; sleepEnd: string }> {
  const out: Record<string, { sleepMin: number; sleepStart: string; sleepEnd: string }> = {};
  for (const s of sessions) {
    const asleep = s.stages?.length ? s.stages.filter((st) => !AWAKE.has(st.stage)).reduce((t, st) => t + st.durationMinutes, 0) : s.value;
    if (!(asleep > 0)) continue;
    const d = localDay(s.endDate);
    const cur = out[d];
    out[d] = cur
      ? { sleepMin: cur.sleepMin + Math.round(asleep), sleepStart: s.startDate < cur.sleepStart ? s.startDate : cur.sleepStart, sleepEnd: s.endDate > cur.sleepEnd ? s.endDate : cur.sleepEnd }
      : { sleepMin: Math.round(asleep), sleepStart: s.startDate, sleepEnd: s.endDate };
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

/** A watch run that matches one you tracked in the app (starts within 10 minutes) is skipped. */
export function overlapsAppRun(w: WatchWorkout, runs: readonly Pick<WorkoutLog, 'startedAt' | 'run'>[]): boolean {
  const t = Date.parse(w.startDate);
  return runs.some((r) => !r.run?.imported && Math.abs(r.startedAt - t) <= 10 * 60_000);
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
 * A simple, non-medical cue from last night's sleep and this morning's resting heart rate
 * against your own 14-day baseline. Short sleep (< 6 h) or a resting HR 5+ bpm above
 * baseline suggests an easier day.
 */
export function readiness(logs: readonly Pick<DailyLog, 'date' | 'health'>[], today: string): Readiness {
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
  const reasons: string[] = [];
  if (sleepMin !== undefined && sleepMin < 360) reasons.push(`${fmtSleep(sleepMin)} sleep`);
  if (restingHr !== undefined && baselineHr !== undefined && restingHr - baselineHr >= 5) reasons.push(`resting HR ${restingHr - baselineHr} bpm above your usual`);
  const base = { sleepMin, restingHr, baselineHr };
  return reasons.length
    ? { tone: 'easy', title: 'Consider an easier session', detail: `${capitalise(reasons.join(' and '))}. Lighter weights, easy pace, or extra rest are all fine today.`, ...base }
    : { tone: 'good', title: 'Good to go', detail: 'Sleep and resting heart rate look normal for you.', ...base };
}

export const fmtSleep = (min: number) => `${Math.floor(min / 60)}h ${String(Math.round(min % 60)).padStart(2, '0')}m`;
const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
