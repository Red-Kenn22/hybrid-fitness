import { toDateKey } from '../engines/dates';
import { paceFrom, totalSec } from '../engines/running';
import type { CyclePhase, RunMode, RunSession, WorkoutLog, YogaSession } from '../types';
import { newId } from './ids';

type CycleSnap = { phase: CyclePhase; day: number } | null | undefined;

function base(kind: WorkoutLog['kind'], name: string, now: number, cycle: CycleSnap): WorkoutLog {
  const log: WorkoutLog = {
    id: newId(),
    kind,
    name,
    status: 'active',
    startedAt: now,
    date: toDateKey(new Date(now)),
    exerciseIds: [],
    exercises: [],
    totalVolumeKg: 0,
    prs: [],
    updatedAt: now,
  };
  if (cycle) {
    log.cyclePhase = cycle.phase;
    log.cycleDay = cycle.day;
  }
  return log;
}

/** A live run (status 'active' so a reload resumes it). */
export function newRunLog(opts: {
  mode: RunMode;
  programmeId?: string;
  session?: RunSession;
  now?: number;
  cycle?: CycleSnap;
}): WorkoutLog {
  const now = opts.now ?? Date.now();
  const log = base('run', opts.session?.name ?? (opts.mode === 'treadmill' ? 'Treadmill run' : 'Free run'), now, opts.cycle);
  log.run = { mode: opts.mode, movingSec: 0, distanceM: 0, splits: [], pausedMs: 0 };
  if (opts.programmeId) {
    log.programmeId = opts.programmeId;
    log.run.programmeId = opts.programmeId;
  }
  if (opts.session) {
    log.dayId = opts.session.id;
    log.run.sessionId = opts.session.id;
    log.run.plannedSec = totalSec(opts.session.segments);
  }
  return log;
}

/** Moving time in seconds: wall time since start, minus pauses (frozen while paused). */
export function movingSecAt(log: Pick<WorkoutLog, 'startedAt' | 'run'>, now: number): number {
  const run = log.run;
  if (!run) return 0;
  const end = run.pausedAt ?? now;
  return Math.max(0, (end - log.startedAt - run.pausedMs) / 1000);
}

export function pauseRun(log: WorkoutLog, now: number): WorkoutLog {
  if (!log.run || log.run.pausedAt) return log;
  return { ...log, run: { ...log.run, pausedAt: now }, updatedAt: now };
}

export function resumeRun(log: WorkoutLog, now: number): WorkoutLog {
  if (!log.run?.pausedAt) return log;
  const { pausedAt, ...run } = log.run;
  return { ...log, run: { ...run, pausedMs: run.pausedMs + (now - pausedAt) }, updatedAt: now };
}

export function finishRun(log: WorkoutLog, now: number, extra: { rpe?: number; note?: string; distanceM?: number }): WorkoutLog {
  if (!log.run) return log;
  const movingSec = Math.round(movingSecAt(log, now));
  const { pausedAt: _p, ...run } = log.run;
  const distanceM = Math.round(extra.distanceM ?? run.distanceM);
  const distanceEdited = extra.distanceM !== undefined && Math.abs(distanceM - run.distanceM) > 50;
  const next: WorkoutLog = {
    ...log,
    status: 'completed',
    endedAt: log.startedAt + run.pausedMs + movingSec * 1000,
    run: { ...run, movingSec, distanceM, splits: distanceEdited ? [] : run.splits },
    updatedAt: now,
  };
  if (extra.rpe) next.run!.rpe = extra.rpe;
  if (extra.note) next.note = extra.note;
  return next;
}

/** A run entered after the fact (e.g. tracked on a watch). */
export function manualRunLog(opts: {
  date: string;
  distanceM: number;
  movingSec: number;
  rpe?: number;
  note?: string;
  name?: string;
  cycle?: CycleSnap;
  now?: number;
}): WorkoutLog {
  const now = opts.now ?? Date.now();
  // Start at noon on that day so it sorts sensibly among sessions.
  const [y, m, d] = opts.date.split('-').map(Number) as [number, number, number];
  const startedAt = new Date(y, m - 1, d, 12).getTime();
  const log = base('run', opts.name ?? 'Run', startedAt, opts.cycle);
  log.status = 'completed';
  log.endedAt = startedAt + opts.movingSec * 1000;
  log.updatedAt = now;
  log.run = { mode: 'gps', movingSec: Math.round(opts.movingSec), distanceM: Math.round(opts.distanceM), splits: [], pausedMs: 0, manual: true };
  if (opts.rpe) log.run.rpe = opts.rpe;
  if (opts.note) log.note = opts.note;
  return log;
}

export function yogaLog(opts: { session?: YogaSession; programmeId?: string; minutes: number; now?: number; cycle?: CycleSnap; name?: string }): WorkoutLog {
  const now = opts.now ?? Date.now();
  const startedAt = now - opts.minutes * 60_000;
  const log = base('yoga', opts.name ?? opts.session?.name ?? 'Yoga', startedAt, opts.cycle);
  log.status = 'completed';
  log.endedAt = now;
  log.yoga = { minutes: opts.minutes };
  if (opts.session) {
    log.dayId = opts.session.id;
    log.yoga.sessionId = opts.session.id;
    log.yoga.youtube = opts.session.youtube;
  }
  if (opts.programmeId) {
    log.programmeId = opts.programmeId;
    log.yoga.programmeId = opts.programmeId;
  }
  return log;
}

export const avgPace = (log: WorkoutLog) => (log.run ? paceFrom(log.run.distanceM, log.run.movingSec) : null);

/** Where the live screen for an active session lives. */
export const activeRoute = (log: Pick<WorkoutLog, 'kind'>) => (log.kind === 'run' ? '/train/run' : '/train/session');
