import type { Exercise, Programme, TrainingLocation, TrainingSettings } from '../types';
import exercisesJson from './exercises.json';
import balancedFoundations from './programmes/balanced-foundations-3day.json';
import coreAbs10 from './programmes/core-abs-10min.json';
import sculptStrength from './programmes/sculpt-strength-3day.json';
import strength3 from './programmes/strength-3day.json';
import strength4 from './programmes/strength-4day.json';
import strength5 from './programmes/strength-5day.json';
import timeCrunch from './programmes/time-crunch-20.json';

/** Bundled reference data — zero Firestore reads. */
export const EXERCISES = exercisesJson as Exercise[];
export const CORE_ABS_PROGRAMME_ID = 'core-abs-10min';
export const PROGRAMMES = [sculptStrength, balancedFoundations, coreAbs10, strength3, strength4, strength5, timeCrunch] as Programme[];

const exerciseMap = new Map(EXERCISES.map((e) => [e.id, e]));
const programmeMap = new Map(PROGRAMMES.map((p) => [p.id, p]));

export function getExercise(id: string): Exercise | undefined {
  return exerciseMap.get(id);
}

export function allProgrammes(custom?: readonly Programme[]): Programme[] {
  return custom?.length ? [...custom, ...PROGRAMMES] : PROGRAMMES;
}

export function getProgramme(id: string, custom?: readonly Programme[]): Programme | undefined {
  return custom?.find((p) => p.id === id) ?? programmeMap.get(id);
}

export const DEFAULT_TRAINING: TrainingSettings = {
  location: 'gym',
  barbellIncrementKg: 2.5,
  dumbbellIncrementKg: 2,
  defaultRestSec: 90,
};

/** Training settings with defaults for profiles created before Phase 2. */
export function trainingSettings(profile: { training?: TrainingSettings }): TrainingSettings {
  return { ...DEFAULT_TRAINING, ...profile.training };
}

const HOME_EQUIPMENT = new Set(['bodyweight', 'dumbbell', 'kettlebell', 'band']);

export function isHomeFriendly(ex: Exercise): boolean {
  return HOME_EQUIPMENT.has(ex.equipment);
}

/** Swap candidates for an exercise, filtered to what's available at the location. */
export function swapOptions(exerciseId: string, location: TrainingLocation): Exercise[] {
  const ex = getExercise(exerciseId);
  if (!ex) return [];
  return ex.alts
    .map((id) => getExercise(id))
    .filter((e): e is Exercise => e !== undefined && (location === 'gym' || isHomeFriendly(e)));
}

/**
 * The exercise to actually perform at a location. Gym keeps the prescription; home walks
 * the alternatives graph (breadth-first) to the nearest home-friendly option.
 * Optional `exclude` prevents two prescriptions in the same session resolving to the same exercise.
 */
export function resolveForLocation(
  exerciseId: string,
  location: TrainingLocation,
  exclude?: ReadonlySet<string>,
): string {
  const start = getExercise(exerciseId);
  if (!start || location === 'gym') return exerciseId;
  if (isHomeFriendly(start) && !exclude?.has(exerciseId)) return exerciseId;
  const seen = new Set([exerciseId]);
  const queue = [...start.alts];
  let fallback: string | null = isHomeFriendly(start) ? exerciseId : null;
  while (queue.length) {
    const id = queue.shift() as string;
    if (seen.has(id)) continue;
    seen.add(id);
    const ex = getExercise(id);
    if (!ex) continue;
    if (isHomeFriendly(ex)) {
      if (!exclude?.has(id)) return id;
      fallback ??= id;
    }
    queue.push(...ex.alts);
  }
  return fallback ?? exerciseId;
}

/** Resolve all prescriptions in a programme day while avoiding duplicate home swaps. */
export function resolveDayExercises(
  prescriptions: readonly { exerciseId: string }[],
  location: TrainingLocation,
): string[] {
  const used = new Set<string>();
  return prescriptions.map((rx) => {
    const id = resolveForLocation(rx.exerciseId, location, used);
    used.add(id);
    return id;
  });
}

export function mediaUrl(media: string, frame: 0 | 1): string {
  return `${import.meta.env.BASE_URL}exercises/${media}/${frame}.webp`;
}

/** Simple ranked search over names, muscles and equipment. */
export function searchExercises(query: string, location: TrainingLocation): Exercise[] {
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
  return EXERCISES.filter((e) => location === 'gym' || isHomeFriendly(e)).filter((e) => {
    const hay = `${e.name} ${e.muscles.join(' ')} ${e.equipment} ${e.pattern}`.toLowerCase();
    return tokens.every((t) => hay.includes(t));
  });
}
