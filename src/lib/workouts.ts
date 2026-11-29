import { resolveDayExercises, resolveForLocation } from '../data/training';
import { toDateKey } from '../engines/dates';
import { bestSet, detectPRs, sessionVolumeKg } from '../engines/overload';
import type {
  CyclePhase,
  LiftBest,
  LoggedExercise,
  LoggedSet,
  Prescription,
  Programme,
  ProgrammeDay,
  TrainingLocation,
  WorkoutLog,
} from '../types';
import { newId } from './ids';

export function blankSets(n: number): LoggedSet[] {
  return Array.from({ length: n }, () => ({ done: false }));
}

export function loggedFromPrescription(rx: Prescription, location: TrainingLocation, resolvedId?: string): LoggedExercise {
  const { exerciseId, ...prescription } = rx;
  const performed = resolvedId ?? resolveForLocation(exerciseId, location);
  const ex: LoggedExercise = { key: newId(), exerciseId: performed, prescription, sets: blankSets(rx.sets) };
  if (performed !== exerciseId) ex.swappedFrom = exerciseId;
  return ex;
}

export function exerciseIdsOf(exercises: readonly LoggedExercise[]): string[] {
  return [...new Set(exercises.map((e) => e.exerciseId))];
}

export function newSession(opts: {
  name: string;
  exercises: LoggedExercise[];
  now?: number;
  programmeId?: string;
  dayId?: string;
  cycle?: { phase: CyclePhase; day: number } | null;
}): WorkoutLog {
  const now = opts.now ?? Date.now();
  const log: WorkoutLog = {
    id: newId(),
    kind: 'strength',
    name: opts.name,
    status: 'active',
    startedAt: now,
    date: toDateKey(new Date(now)),
    exerciseIds: exerciseIdsOf(opts.exercises),
    exercises: opts.exercises,
    totalVolumeKg: 0,
    prs: [],
    updatedAt: now,
  };
  if (opts.programmeId) log.programmeId = opts.programmeId;
  if (opts.dayId) log.dayId = opts.dayId;
  if (opts.cycle) {
    log.cyclePhase = opts.cycle.phase;
    log.cycleDay = opts.cycle.day;
  }
  return log;
}

export function sessionFromDay(
  programme: Programme,
  day: ProgrammeDay,
  location: TrainingLocation,
  opts: { now?: number; cycle?: { phase: CyclePhase; day: number } | null } = {},
): WorkoutLog {
  const resolved = resolveDayExercises(day.exercises, location);
  return newSession({
    name: day.name,
    exercises: day.exercises.map((rx, i) => loggedFromPrescription(rx, location, resolved[i])),
    programmeId: programme.id,
    dayId: day.id,
    ...opts,
  });
}

/** Keep derived fields (exerciseIds, volume) in sync before every save. */
export function touchSession(log: WorkoutLog, now = Date.now()): WorkoutLog {
  return { ...log, exerciseIds: exerciseIdsOf(log.exercises), totalVolumeKg: sessionVolumeKg(log.exercises), updatedAt: now };
}

/** Mark a session complete, compute PRs against previous bests and return updated bests. */
export function finishSession(
  log: WorkoutLog,
  bests: Readonly<Record<string, LiftBest>>,
  now = Date.now(),
): { log: WorkoutLog; bests: Record<string, LiftBest> } {
  // Drop untouched sets so history only holds what was actually done.
  const exercises = log.exercises
    .map((e) => ({ ...e, sets: e.sets.filter((s) => s.done) }))
    .filter((e) => e.sets.length > 0);
  const previous = new Map(Object.entries(bests).map(([id, b]) => [id, b.e1rmKg]));
  const prs = detectPRs(exercises, previous);
  const nextBests: Record<string, LiftBest> = { ...bests };
  for (const ex of exercises) {
    const b = bestSet(ex.sets);
    if (!b) continue;
    const cur = nextBests[ex.exerciseId];
    if (!cur || b.e1rmKg > cur.e1rmKg) nextBests[ex.exerciseId] = { e1rmKg: b.e1rmKg, weightKg: b.weightKg, reps: b.reps, date: log.date };
  }
  const finished = touchSession({ ...log, exercises, status: 'completed', endedAt: now, prs }, now);
  return { log: finished, bests: nextBests };
}

/** Live PR check for a single set while logging. */
export function isPRSet(e1rmKg: number, exerciseId: string, bests: Readonly<Record<string, LiftBest>>): boolean {
  const prev = bests[exerciseId];
  return prev !== undefined && e1rmKg > prev.e1rmKg + 0.05;
}
