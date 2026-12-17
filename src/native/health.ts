import { persist, type DataStore } from '../firebase/repositories';
import { getCycleStatus } from '../engines/cycle';
import { addDays, todayKey } from '../engines/dates';
import {
  averageByDay,
  findOverlappingAppRun,
  importedRunId,
  isRunWorkout,
  latestByDay,
  localDay,
  mergeHealthDay,
  runFromWorkout,
  sleepByDay,
  stepsByDay,
  type HealthDayInput,
} from '../engines/healthSync';
import { emptyLog, finaliseLog } from '../lib/dailyLog';
import type { CycleRecord, UserProfile, WorkoutLog } from '../types';
import { isNative } from './platform';

/**
 * Health Connect (Android app only): reads steps, sleep, resting heart rate, weight and runs
 * recorded on a watch, and folds them into dailyLogs / workoutLogs. Nothing is sent anywhere
 * else; the plugin is loaded lazily so the website never downloads it.
 */

// Distance and active calories are needed for watch runs: the plugin reads both in one
// request for each workout, so without either the run's distance comes back empty.
export const READ = ['steps', 'sleep', 'restingHeartRate', 'heartRate', 'weight', 'workouts', 'distance', 'calories'] as const;
export type HealthReadType = (typeof READ)[number];

const KEY = 'hybrid:health';
export const HEALTH_EVENT = 'hybrid:health-synced';

export interface MetricSyncDiagnostic {
  /** Number of days (or runs) with data returned in the sync window. */
  count: number;
  /** Error message if reading this metric from Health Connect failed. */
  error?: string;
}

export interface HealthDiagnostics {
  granted: string[];
  denied: string[];
  metrics?: {
    steps: MetricSyncDiagnostic;
    sleep: MetricSyncDiagnostic;
    restingHeartRate: MetricSyncDiagnostic;
    weight: MetricSyncDiagnostic;
    workouts: MetricSyncDiagnostic;
  };
}

export interface HealthState {
  connected: boolean;
  lastSync?: number;
  lastResult?: string;
  /** Per-metric permissions and counts/errors from the last sync or permission check. */
  diagnostics?: HealthDiagnostics;
  /** Imported runs you deleted, so a re-sync doesn't bring them back. */
  skipped?: string[];
}

export function healthState(): HealthState {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as HealthState) : { connected: false };
  } catch {
    return { connected: false };
  }
}

function setHealthState(s: HealthState) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage blocked */
  }
  window.dispatchEvent(new Event(HEALTH_EVENT));
}

/**
 * Never return the plugin object itself from an async function: Capacitor plugins are proxies
 * that answer to any method name, including `then`, so awaiting one hangs forever.
 */
const healthModule = () => import('@capgo/capacitor-health');

export type Availability = { ok: true } | { ok: false; reason: string };

export async function healthAvailability(): Promise<Availability> {
  if (!isNative) return { ok: false, reason: 'Health Connect is only available in the Android app.' };
  try {
    const check = (await healthModule()).Health.isAvailable();
    const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Health Connect didn’t respond. Close and reopen the app, then try again.')), 10_000));
    const res = await Promise.race([check, timeout]);
    return res.available ? { ok: true } : { ok: false, reason: res.reason ?? 'Health Connect isn’t available on this phone. Install or update it from the Play Store.' };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : 'Health Connect isn’t available.' };
  }
}

/** Checks current Health Connect read permissions without prompting, and refreshes cached diagnostics. */
export async function checkHealthPermissions(): Promise<{ granted: string[]; denied: string[] }> {
  if (!isNative) return { granted: [], denied: [] };
  const res = await (await healthModule()).Health.checkAuthorization({ read: [...READ] });
  const prev = healthState();
  setHealthState({
    ...prev,
    diagnostics: {
      granted: res.readAuthorized,
      denied: res.readDenied,
      ...(prev.diagnostics?.metrics ? { metrics: prev.diagnostics.metrics } : {}),
    },
  });
  return { granted: res.readAuthorized, denied: res.readDenied };
}

/** Shows Health Connect's permission sheet. Returns the types allowed and denied. */
export async function connectHealth(): Promise<{ granted: string[]; denied: string[] }> {
  const res = await (await healthModule()).Health.requestAuthorization({ read: [...READ] });
  const prev = healthState();
  const granted = res.readAuthorized;
  const denied = res.readDenied;
  setHealthState({
    ...prev,
    connected: granted.length > 0,
    diagnostics: {
      granted,
      denied,
      ...(prev.diagnostics?.metrics ? { metrics: prev.diagnostics.metrics } : {}),
    },
  });
  return { granted, denied };
}

export function disconnectHealth() {
  setHealthState({ ...healthState(), connected: false });
}

export function clearHealthState() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* storage blocked */
  }
  window.dispatchEvent(new Event(HEALTH_EVENT));
}

export function forgetImportedRun(id: string) {
  const s = healthState();
  setHealthState({ ...s, skipped: [...(s.skipped ?? []).filter((x) => x !== id), id].slice(-200) });
}

export async function openHealthSettings() {
  await (await healthModule()).Health.openHealthConnectSettings();
}

/** Local midnight at the start of a date, as an ISO instant. */
const startOfDay = (date: string) => new Date(`${date}T00:00:00`).toISOString();

/** Every value is fetched separately, so one missing permission doesn't stop the rest. */
async function safe<T>(p: Promise<T>, fallback: T): Promise<T> {
  try {
    return await p;
  } catch (err) {
    console.warn('[health] read failed', err);
    return fallback;
  }
}

async function safeRead<T>(p: Promise<T>, fallback: T): Promise<{ data: T; error?: string }> {
  try {
    return { data: await p };
  } catch (err) {
    console.warn('[health] read failed', err);
    return { data: fallback, error: err instanceof Error ? err.message : String(err) };
  }
}

function firstValue<T>(watch: (cb: (v: T) => void) => () => void): Promise<T> {
  return new Promise((resolve) => {
    let unsub: (() => void) | null = null;
    let done = false;
    unsub = watch((v) => {
      if (done) return;
      done = true;
      resolve(v);
      queueMicrotask(() => unsub?.());
    });
    if (done) unsub();
  });
}

export interface SyncResult {
  days: number;
  runs: number;
}

/** Reads the last `days` days from Health Connect and writes what changed. */
export async function syncHealth(store: DataStore, ctx: { profile: UserProfile; cycles: readonly CycleRecord[] | null; days?: number }): Promise<SyncResult> {
  const { Health } = await healthModule();
  const today = todayKey();
  const days = ctx.days ?? (healthState().lastSync ? 14 : 30);
  const fromDate = addDays(today, -(days - 1));
  const nowMs = Date.now();
  // Without READ_HEALTH_DATA_HISTORY, Health Connect caps reads to 30 days; clamp just inside that boundary.
  const minWindowMs = nowMs - 29.5 * 86_400_000;
  const clampedIso = (iso: string) => new Date(Math.max(Date.parse(iso), minWindowMs)).toISOString();
  const startDate = clampedIso(startOfDay(fromDate));
  // Start a day early so a night ending on the first day is complete.
  const sleepStartDate = clampedIso(startOfDay(addDays(fromDate, -1)));
  const endDate = new Date(nowMs).toISOString();

  // `limit: 0` tells @capgo/capacitor-health to paginate through every record in the time window
  // instead of stopping after the oldest N records (Health Connect returns pages oldest-first).
  const [auth, stepRes, sleepRes, restingRes, weightRes, workoutsRes] = await Promise.all([
    safe(Health.checkAuthorization({ read: [...READ] }).then((r): typeof r | null => r), null),
    safeRead(Health.queryAggregated({ dataType: 'steps', startDate, endDate, bucket: 'day', aggregation: 'sum' }).then((r) => r.samples), []),
    safeRead(Health.readSamples({ dataType: 'sleep', startDate: sleepStartDate, endDate, limit: 0 }).then((r) => r.samples), []),
    safeRead(Health.readSamples({ dataType: 'restingHeartRate', startDate, endDate, limit: 0 }).then((r) => r.samples), []),
    safeRead(Health.readSamples({ dataType: 'weight', startDate, endDate, limit: 0 }).then((r) => r.samples), []),
    safeRead(Health.queryWorkouts({ startDate, endDate, limit: 0 }).then((r) => r.workouts), []),
  ]);

  const steps = stepsByDay(stepRes.data);
  const nights = sleepByDay(sleepRes.data.map((s) => ({ startDate: s.startDate, endDate: s.endDate, value: s.value, stages: s.stages })));
  const rhr = averageByDay(restingRes.data);
  const kg = latestByDay(weightRes.data);

  // Single range query when online (instead of up to 30 serial getDoc reads); falls back to per-day getChecked offline.
  const rangeLogs = await safe(store.dailyLogs.getRangeChecked(fromDate, today), null);
  const existingByDate = rangeLogs ? new Map(rangeLogs.map((l) => [l.date, l])) : null;

  let changedDays = 0;
  for (let d = fromDate; d <= today; d = addDays(d, 1)) {
    const night = nights[d];
    const input: HealthDayInput = {
      steps: steps[d] || undefined,
      sleepMin: night?.sleepMin,
      sleepStart: night?.sleepStart,
      sleepEnd: night?.sleepEnd,
      restingHr: rhr[d],
      weightKg: kg[d],
    };
    if (Object.values(input).every((v) => v === undefined)) continue;
    const existing = existingByDate ? (existingByDate.get(d) ?? null) : await safe(store.dailyLogs.getChecked(d), undefined);
    // Offline or unreadable for an uncached day: skip so we never overwrite meals/habits.
    if (existing === undefined) continue;
    const merged = mergeHealthDay(existing ?? emptyLog(d), input);
    if (merged) {
      changedDays++;
      persist(store.dailyLogs.save(finaliseLog(merged)));
    }
  }

  // Watch runs: skip ones already imported; merge watch HR onto overlapping in-app runs.
  const runs = workoutsRes.data.filter(isRunWorkout);
  let imported = 0;
  if (runs.length) {
    const recent = await firstValue<WorkoutLog[]>((cb) => store.workouts.watchSince(Date.parse(startDate) - 86_400_000, cb));
    const ids = new Set([...recent.map((w) => w.id), ...(healthState().skipped ?? [])]);
    const appRuns = recent.filter((w) => w.kind === 'run');
    const fetchHr = (w: { startDate: string; endDate: string }) =>
      safe(
        // One bucket covering the whole run (a 'week' bucket is longer than any run).
        Health.queryAggregated({ dataType: 'heartRate', startDate: w.startDate, endDate: w.endDate, bucket: 'week', aggregation: ['average', 'max'] }).then((r) => {
          const b = r.samples[0];
          return b?.values.average && b.values.max ? { avg: Math.round(b.values.average), max: Math.round(b.values.max) } : null;
        }),
        null,
      );
    for (const w of runs) {
      const runId = importedRunId(w);
      if (ids.has(runId)) continue;
      const overlap = findOverlappingAppRun(w, appRuns);
      if (overlap) {
        if (overlap.run && overlap.run.avgHr === undefined) {
          const hr = await fetchHr(w);
          if (hr) {
            overlap.run = { ...overlap.run, avgHr: hr.avg, maxHr: hr.max };
            persist(store.workouts.save({ ...overlap, updatedAt: Date.now() }));
          }
        }
        continue;
      }
      ids.add(runId);
      const hr = await fetchHr(w);
      const dateKey = localDay(w.startDate);
      const cycle = ctx.profile.cycleSettings.enabled && ctx.cycles?.length ? getCycleStatus(dateKey, ctx.cycles, ctx.profile.cycleSettings) : null;
      persist(store.workouts.save(runFromWorkout(w, { hr, cycle: cycle ? { phase: cycle.phase, day: cycle.cycleDay } : null })));
      imported++;
    }
  }

  const prev = healthState();
  const diagnostics: HealthDiagnostics = {
    granted: auth?.readAuthorized ?? prev.diagnostics?.granted ?? [],
    denied: auth?.readDenied ?? prev.diagnostics?.denied ?? [],
    metrics: {
      steps: { count: Object.keys(steps).length, ...(stepRes.error ? { error: stepRes.error } : {}) },
      sleep: { count: Object.keys(nights).length, ...(sleepRes.error ? { error: sleepRes.error } : {}) },
      restingHeartRate: { count: Object.keys(rhr).length, ...(restingRes.error ? { error: restingRes.error } : {}) },
      weight: { count: Object.keys(kg).length, ...(weightRes.error ? { error: weightRes.error } : {}) },
      workouts: { count: runs.length, ...(workoutsRes.error ? { error: workoutsRes.error } : {}) },
    },
  };

  const result = { days: changedDays, runs: imported };
  setHealthState({ ...prev, connected: true, lastSync: Date.now(), lastResult: describe(result), diagnostics });
  return result;
}

function describe(r: SyncResult): string {
  if (!r.days && !r.runs) return 'Up to date';
  const parts = [];
  if (r.days) parts.push(`${r.days} day${r.days === 1 ? '' : 's'} updated`);
  if (r.runs) parts.push(`${r.runs} watch run${r.runs === 1 ? '' : 's'} added`);
  return parts.join(', ');
}
