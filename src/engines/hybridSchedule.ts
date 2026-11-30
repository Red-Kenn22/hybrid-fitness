import type { RunSession, WorkoutLog } from '../types';
import { addDays } from './dates';

/**
 * Pure concurrent-training helpers: detect when heavy lower-body lifting and hard/long
 * running stack back-to-back so TodayScreen can surface a calm scheduling tip.
 */

const LOWER_NAME_RE = /\b(?:lower|legs?|full body|crunch|squat|deadlift|rdl|lunge|hinge|glutes?|thruster|step-up)\b/i;
const LOWER_EX_RE = /squat|deadlift|rdl|lunge|leg-press|hip-thrust|split-squat|step-up|hamstring|quad|calf/i;
const HARD_RUN_NAME_RE = /\b(?:intervals?|tempo|race|time trial|long run|half marathon|10k|5k)\b/i;
const HARD_INTENSITIES = new Set(['interval', 'tempo', 'race10k', 'raceHalf']);

export function isLowerStrengthDay(day: { name: string; focus?: string }): boolean {
  return LOWER_NAME_RE.test(day.name) || LOWER_NAME_RE.test(day.focus ?? '');
}

export function isLowerStrengthLog(log: Pick<WorkoutLog, 'kind' | 'name' | 'exerciseIds'>): boolean {
  if (log.kind !== 'strength') return false;
  return LOWER_NAME_RE.test(log.name) || log.exerciseIds.some((id) => LOWER_EX_RE.test(id));
}

export function isHardRunSession(session: Pick<RunSession, 'name' | 'segments'>): boolean {
  if (session.segments.some((s) => HARD_INTENSITIES.has(s.intensity))) return true;
  const runSec = session.segments.filter((s) => s.intensity !== 'walk').reduce((t, s) => t + s.sec, 0);
  return runSec >= 45 * 60;
}

export function isHardRunLog(log: Pick<WorkoutLog, 'kind' | 'name' | 'run'>): boolean {
  if (log.kind !== 'run' || !log.run) return false;
  if (log.run.movingSec >= 45 * 60 || log.run.distanceM >= 8_000) return true;
  if ((log.run.rpe ?? 0) >= 7) return true;
  return HARD_RUN_NAME_RE.test(log.name);
}

/**
 * Calm, non-blocking concurrent-training tip for `date` based on yesterday's/today's
 * completed sessions and the user's upcoming planned strength/running sessions.
 */
export function interferenceTip(opts: {
  date: string;
  recent: readonly WorkoutLog[];
  nextStrength?: { name: string; focus?: string } | null;
  nextRun?: Pick<RunSession, 'name' | 'segments'> | null;
}): string | null {
  const yesterday = addDays(opts.date, -1);
  const done = opts.recent.filter((w) => w.status === 'completed' && (w.date === opts.date || w.date === yesterday));
  const doneToday = done.filter((w) => w.date === opts.date);
  const ranToday = doneToday.some((w) => w.kind === 'run');
  const liftedToday = doneToday.some((w) => w.kind === 'strength');

  if (ranToday && liftedToday) {
    return 'Double session day — aim for carbs and protein between sessions, and prioritise sleep tonight.';
  }
  const recentHardRun = done.some(isHardRunLog);
  if (recentHardRun && !liftedToday && opts.nextStrength && isLowerStrengthDay(opts.nextStrength)) {
    return 'Fresh off a tough run — consider an extra warm-up, slightly lighter leg work, or an upper session today.';
  }
  const recentLowerLift = done.some(isLowerStrengthLog);
  if (recentLowerLift && !ranToday && opts.nextRun && isHardRunSession(opts.nextRun)) {
    return 'Heavy legs from recent strength work — keep your next run easy, or swap in an easy run before speed work.';
  }
  return null;
}
