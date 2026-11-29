import type { CyclePhase, WorkoutLog } from '../types';
import { addDays, parseDateKey } from './dates';
import { bestSet } from './overload';

/** Monday of the week containing `date` (YYYY-MM-DD). */
export function weekStart(date: string): string {
  const day = parseDateKey(date).getDay(); // 0 = Sunday
  return addDays(date, -((day + 6) % 7));
}

export interface WeekTotals {
  week: string;
  volumeKg: number;
  runKm: number;
  sessions: number;
  minutes: number;
}

const completed = (logs: readonly WorkoutLog[]) => logs.filter((l) => l.status === 'completed');

/** One row per week from `from` to `to` (inclusive), empty weeks included. */
export function weeklyTotals(logs: readonly WorkoutLog[], from: string, to: string): WeekTotals[] {
  const rows = new Map<string, WeekTotals>();
  for (let w = weekStart(from); w <= to; w = addDays(w, 7)) rows.set(w, { week: w, volumeKg: 0, runKm: 0, sessions: 0, minutes: 0 });
  for (const l of completed(logs)) {
    const row = rows.get(weekStart(l.date));
    if (!row) continue;
    row.sessions += 1;
    row.volumeKg += l.kind === 'strength' ? l.totalVolumeKg : 0;
    row.runKm += l.run ? l.run.distanceM / 1000 : 0;
    row.minutes += l.run ? l.run.movingSec / 60 : l.yoga ? l.yoga.minutes : l.endedAt ? (l.endedAt - l.startedAt) / 60_000 : 0;
  }
  return [...rows.values()].map((r) => ({ ...r, runKm: Math.round(r.runKm * 10) / 10, minutes: Math.round(r.minutes) }));
}

export interface E1rmPoint {
  date: string;
  e1rmKg: number;
  weightKg: number;
  reps: number;
}

/** Best estimated 1RM per session for one lift, oldest first. */
export function e1rmSeries(logs: readonly WorkoutLog[], exerciseId: string): E1rmPoint[] {
  const out: E1rmPoint[] = [];
  for (const l of completed(logs)) {
    if (l.kind !== 'strength') continue;
    let best: E1rmPoint | null = null;
    for (const ex of l.exercises) {
      if (ex.exerciseId !== exerciseId) continue;
      const b = bestSet(ex.sets);
      if (b && b.weightKg > 0 && (!best || b.e1rmKg > best.e1rmKg)) best = { date: l.date, ...b };
    }
    if (best) out.push(best);
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** Weighted lifts ranked by how many sessions they appear in. */
export function topLifts(logs: readonly WorkoutLog[], n = 6): string[] {
  const counts = new Map<string, number>();
  for (const l of completed(logs)) {
    if (l.kind !== 'strength') continue;
    for (const ex of l.exercises) {
      if (ex.sets.some((s) => s.done && !s.warmup && (s.weightKg ?? 0) > 0)) counts.set(ex.exerciseId, (counts.get(ex.exerciseId) ?? 0) + 1);
    }
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n).map(([id]) => id);
}

/** Session effort: the run's RPE, or the mean of logged set RPEs for strength. */
export function sessionRpe(log: WorkoutLog): number | null {
  if (log.run?.rpe) return log.run.rpe;
  const rpes = log.exercises.flatMap((e) => e.sets.filter((s) => s.done && s.rpe).map((s) => s.rpe as number));
  return rpes.length ? rpes.reduce((a, b) => a + b, 0) / rpes.length : null;
}

export const PHASES: readonly CyclePhase[] = ['menstrual', 'follicular', 'ovulatory', 'luteal'];

export interface PhaseEffort {
  phase: CyclePhase;
  avgRpe: number | null;
  sessions: number;
}

/** Average session RPE in each cycle phase (sessions without a phase or RPE are skipped). */
export function rpeByPhase(logs: readonly WorkoutLog[]): PhaseEffort[] {
  return PHASES.map((phase) => {
    const rpes = completed(logs)
      .filter((l) => l.cyclePhase === phase)
      .map(sessionRpe)
      .filter((r): r is number => r !== null);
    return { phase, sessions: rpes.length, avgRpe: rpes.length ? Math.round((rpes.reduce((a, b) => a + b, 0) / rpes.length) * 10) / 10 : null };
  });
}
