import type { Equipment, LoggedExercise, LoggedSet, Prescription, SessionPR, TrainingSettings } from '../types';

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

/** Load increment for an equipment type, from user settings. */
export function incrementFor(equipment: Equipment, settings: Pick<TrainingSettings, 'barbellIncrementKg' | 'dumbbellIncrementKg'>): number {
  switch (equipment) {
    case 'barbell':
      return settings.barbellIncrementKg;
    case 'dumbbell':
    case 'kettlebell':
      return settings.dumbbellIncrementKg;
    case 'machine':
    case 'cable':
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
  /** Target reps per working set. */
  targetReps: number;
  label: string;
}

/**
 * Double progression from last session's working sets:
 * - every set hit repMax at the same (or higher) weight → add one increment
 * - every set below repMin → drop ~10% (rounded to a loadable weight)
 * - otherwise repeat the weight and aim for one more rep
 * Bodyweight / unweighted work progresses reps (and suggests adding load past repMax).
 */
export function suggestNext(
  prescription: Pick<Prescription, 'repMin' | 'repMax'>,
  lastSets: readonly LoggedSet[],
  increment: number,
): Suggestion {
  const sets = workingSets(lastSets);
  if (sets.length === 0) return { kind: 'none', targetReps: prescription.repMin, label: `Aim for ${prescription.repMin}–${prescription.repMax} reps` };

  const weights = sets.map((s) => s.weightKg ?? 0);
  const reps = sets.map((s) => s.reps ?? 0);
  const topWeight = Math.max(...weights);
  const minReps = Math.min(...reps);
  const maxReps = Math.max(...reps);
  const weighted = topWeight > 0 && increment > 0;

  if (!weighted) {
    if (minReps >= prescription.repMax) {
      return { kind: 'reps', targetReps: prescription.repMax + 1, label: `Hit ${prescription.repMax}+ on every set — add load or slow the tempo` };
    }
    const target = Math.min(prescription.repMax, minReps + 1);
    return { kind: 'reps', targetReps: target, label: `Aim for ${target} reps per set` };
  }

  const atTop = sets.filter((s) => (s.weightKg ?? 0) >= topWeight);
  if (atTop.length === sets.length && minReps >= prescription.repMax) {
    const next = roundToIncrement(topWeight + increment, increment);
    return { kind: 'increase', weightKg: next, targetReps: prescription.repMin, label: `Try ${next} kg × ${prescription.repMin}` };
  }
  if (maxReps < prescription.repMin) {
    const next = Math.max(increment, roundToIncrement(topWeight * 0.9, increment));
    return { kind: 'decrease', weightKg: next, targetReps: prescription.repMin, label: `Drop to ${next} kg and own ${prescription.repMin} reps` };
  }
  const target = Math.min(prescription.repMax, minReps + 1);
  return { kind: 'repeat', weightKg: topWeight, targetReps: target, label: `${topWeight} kg — aim for ${target} reps` };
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
