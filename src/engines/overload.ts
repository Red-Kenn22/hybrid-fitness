import type { Equipment, LiftBest, LoggedExercise, LoggedSet, Prescription, SessionPR, TrainingSettings, WorkoutLog } from '../types';

/** Epley estimated one-rep max. A single rep returns the weight itself. */
export function epley1RM(weightKg: number, reps: number): number {
  if (weightKg <= 0 || reps <= 0) return 0;
  if (reps === 1) return weightKg;
  return weightKg * (1 + reps / 30);
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Completed, non-warm-up sets with both weight and reps. */
export function workingSets(sets: readonly LoggedSet[]): LoggedSet[] {
  return sets.filter((s) => s.done && !s.warmup && (s.reps ?? 0) > 0);
}

export interface BestSet {
  weightKg: number;
  reps: number;
  e1rmKg: number;
}

/** Highest-e1RM working set (weighted sets only). */
export function bestSet(sets: readonly LoggedSet[]): BestSet | null {
  let best: BestSet | null = null;
  for (const s of workingSets(sets)) {
    const w = s.weightKg ?? 0;
    const r = s.reps ?? 0;
    const e = epley1RM(w, r);
    if (e > 0 && (!best || e > best.e1rmKg)) best = { weightKg: w, reps: r, e1rmKg: round1(e) };
  }
  return best;
}

/** Sum of weight × reps across working sets. */
export function volumeKg(sets: readonly LoggedSet[]): number {
  return Math.round(workingSets(sets).reduce((t, s) => t + (s.weightKg ?? 0) * (s.reps ?? 0), 0));
}

export function sessionVolumeKg(exercises: readonly LoggedExercise[]): number {
  return exercises.reduce((t, e) => t + volumeKg(e.sets), 0);
}

/**
 * PRs for a session: each exercise whose best e1RM beats the previous best.
 * `previousBest` maps exerciseId → best e1RM before this session (absent = no history,
 * which doesn't count as a PR so a first session isn't flooded with badges).
 */
export function detectPRs(exercises: readonly LoggedExercise[], previousBest: ReadonlyMap<string, number>): SessionPR[] {
  const bestByExercise = new Map<string, BestSet>();
  for (const ex of exercises) {
    const b = bestSet(ex.sets);
    if (!b) continue;
    const cur = bestByExercise.get(ex.exerciseId);
    if (!cur || b.e1rmKg > cur.e1rmKg) bestByExercise.set(ex.exerciseId, b);
  }
  const prs: SessionPR[] = [];
  for (const [exerciseId, b] of bestByExercise) {
    const prev = previousBest.get(exerciseId);
    if (prev !== undefined && b.e1rmKg > prev + 0.05) prs.push({ exerciseId, e1rmKg: b.e1rmKg, weightKg: b.weightKg, reps: b.reps });
  }
  return prs;
}

/** Recompute the all-time best e1RM for one exercise across completed workouts. */
export function recomputeLiftBest(exerciseId: string, logs: readonly WorkoutLog[]): LiftBest | null {
  let best: LiftBest | null = null;
  for (const log of logs) {
    if (log.status !== 'completed') continue;
    for (const ex of log.exercises) {
      if (ex.exerciseId !== exerciseId) continue;
      const b = bestSet(ex.sets);
      if (b && (!best || b.e1rmKg > best.e1rmKg)) {
        best = { e1rmKg: b.e1rmKg, weightKg: b.weightKg, reps: b.reps, date: log.date };
      }
    }
  }
  return best;
}

/** Load increment for an equipment type, from user settings. */
export function incrementFor(equipment: Equipment, settings: Pick<TrainingSettings, 'barbellIncrementKg' | 'dumbbellIncrementKg'>): number {
  switch (equipment) {
    case 'barbell':
      return settings.barbellIncrementKg;
    case 'dumbbell':
    case 'kettlebell':
      return settings.dumbbellIncrementKg;
    case 'cable':
      return 2.5;
    case 'machine':
      return 5;
    default:
      return 0;
  }
}

/** Round to the nearest loadable weight for the given increment. */
export function roundToIncrement(kg: number, increment: number): number {
  if (increment <= 0) return round1(kg);
  return round1(Math.round(kg / increment) * increment);
}

export type SuggestionKind = 'increase' | 'repeat' | 'decrease' | 'reps' | 'none';

export interface Suggestion {
  kind: SuggestionKind;
  weightKg?: number;
  /** Target reps (or seconds for time-mode exercises) per working set. */
  targetReps: number;
  label: string;
}

export interface SuggestOptions {
  mode?: 'reps' | 'time';
  /** Target RPE from the prescription, used to avoid increasing load after an RPE 9–10 grind. */
  targetRpe?: number;
  /** Increment used when a bodyweight movement (increment === 0) is logged with external load. */
  weightedBodyweightIncrement?: number;
}

/**
 * Double progression from last session's working sets:
 * - every set hit repMax at the same (or higher) weight (and RPE wasn't over target) → add one increment
 * - every set below repMin → drop ~10% (rounded to a loadable weight)
 * - otherwise repeat the weight and aim for one more rep (or +5 s for time-based work)
 * Bodyweight / unweighted work progresses reps/seconds (and suggests adding load past repMax).
 */
export function suggestNext(
  prescription: Pick<Prescription, 'repMin' | 'repMax'>,
  lastSets: readonly LoggedSet[],
  increment: number,
  opts: SuggestOptions = {},
): Suggestion {
  const mode = opts.mode ?? 'reps';
  const isTime = mode === 'time';
  const unitLabel = isTime ? 's' : 'reps';
  const step = isTime ? 5 : 1;
  const fmtTarget = (n: number) => (isTime ? `${n} s` : `${n} reps`);

  const sets = workingSets(lastSets);
  if (sets.length === 0) {
    const range = prescription.repMin === prescription.repMax ? `${prescription.repMin}` : `${prescription.repMin}–${prescription.repMax}`;
    return { kind: 'none', targetReps: prescription.repMin, label: `Aim for ${range} ${unitLabel}` };
  }

  const weights = sets.map((s) => s.weightKg ?? 0);
  const reps = sets.map((s) => s.reps ?? 0);
  const topWeight = Math.max(...weights);
  const minReps = Math.min(...reps);
  const maxReps = Math.max(...reps);
  const effectiveInc = increment > 0 ? increment : topWeight > 0 ? (opts.weightedBodyweightIncrement ?? 2.5) : 0;
  const weighted = topWeight > 0 && effectiveInc > 0;

  if (!weighted) {
    if (minReps >= prescription.repMax) {
      return {
        kind: 'reps',
        targetReps: prescription.repMax + step,
        label: isTime
          ? `Hit ${prescription.repMax} s+ on every set — add load or a harder variation`
          : `Hit ${prescription.repMax}+ on every set — add load or slow the tempo`,
      };
    }
    const target = Math.min(prescription.repMax, minReps + step);
    return { kind: 'reps', targetReps: target, label: `Aim for ${fmtTarget(target)} per set` };
  }

  const loggedRpes = sets.map((s) => s.rpe).filter((r): r is number => typeof r === 'number');
  const maxRpe = loggedRpes.length ? Math.max(...loggedRpes) : undefined;
  const rpeCap = opts.targetRpe ?? 9;
  const rpeTooHigh = maxRpe !== undefined && maxRpe > rpeCap + 0.5;

  const atTop = sets.filter((s) => (s.weightKg ?? 0) >= topWeight);
  if (atTop.length === sets.length && minReps >= prescription.repMax) {
    if (rpeTooHigh) {
      return {
        kind: 'repeat',
        weightKg: topWeight,
        targetReps: prescription.repMax,
        label: `${topWeight} kg × ${prescription.repMax}${isTime ? ' s' : ''} — repeat until RPE ≤ ${rpeCap}`,
      };
    }
    const next = roundToIncrement(topWeight + effectiveInc, effectiveInc);
    return {
      kind: 'increase',
      weightKg: next,
      targetReps: prescription.repMin,
      label: `Try ${next} kg × ${prescription.repMin}${isTime ? ' s' : ''}`,
    };
  }
  if (maxReps < prescription.repMin) {
    const next = Math.max(effectiveInc, roundToIncrement(topWeight * 0.9, effectiveInc));
    return { kind: 'decrease', weightKg: next, targetReps: prescription.repMin, label: `Drop to ${next} kg and own ${fmtTarget(prescription.repMin)}` };
  }
  const target = Math.min(prescription.repMax, minReps + step);
  return { kind: 'repeat', weightKg: topWeight, targetReps: target, label: `${topWeight} kg — aim for ${fmtTarget(target)}` };
}

/** "65 kg × 8, 8, 7" summary of working sets. */
export function formatSets(sets: readonly LoggedSet[], mode: 'reps' | 'time' = 'reps'): string {
  const ws = workingSets(sets);
  if (ws.length === 0) return '';
  const unit = mode === 'time' ? 's' : '';
  const sameWeight = ws.every((s) => (s.weightKg ?? 0) === (ws[0]?.weightKg ?? 0));
  const w0 = ws[0]?.weightKg ?? 0;
  if (sameWeight) {
    const prefix = w0 > 0 ? `${w0} kg × ` : '';
    return prefix + ws.map((s) => `${s.reps}${unit}`).join(', ');
  }
  return ws.map((s) => `${(s.weightKg ?? 0) > 0 ? `${s.weightKg}×` : ''}${s.reps}${unit}`).join(', ');
}
