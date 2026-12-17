import { getProgramme } from '../../data/training';
import { getCycleStatus } from '../../engines/cycle';
import { todayKey } from '../../engines/dates';
import { bestSet, recomputeLiftBest } from '../../engines/overload';
import { persist, type DataStore } from '../../firebase/repositories';
import { newSession, sessionFromDay } from '../../lib/workouts';
import type { CycleRecord, LiftBest, TrainingLocation, UserProfile, WorkoutLog } from '../../types';

export function cycleSnapshot(profile: UserProfile, cycles: readonly CycleRecord[] | null) {
  if (!profile.cycleSettings.enabled || !cycles?.length) return null;
  const s = getCycleStatus(todayKey(), cycles, profile.cycleSettings);
  return s ? { phase: s.phase, day: s.cycleDay } : null;
}

/** Create and persist a session for a programme day. Returns the new log. */
export function startProgrammeDay(
  store: DataStore,
  profile: UserProfile,
  cycles: readonly CycleRecord[] | null,
  programmeId: string,
  dayIndex: number,
  location: TrainingLocation,
): WorkoutLog | null {
  const programme = getProgramme(programmeId, profile.customProgrammes);
  const day = programme?.days[dayIndex];
  if (!programme || !day) return null;
  const log = sessionFromDay(programme, day, location, { cycle: cycleSnapshot(profile, cycles) });
  persist(store.workouts.save(log));
  return log;
}

export function startEmptyWorkout(store: DataStore, profile: UserProfile, cycles: readonly CycleRecord[] | null): WorkoutLog {
  const log = newSession({ name: 'Workout', exercises: [], cycle: cycleSnapshot(profile, cycles) });
  persist(store.workouts.save(log));
  return log;
}

/**
 * Delete a completed workout and recompute `profile.liftBests` only for lifts whose
 * current all-time best may have come from this session (0 extra reads otherwise).
 */
export async function deleteWorkoutAndRecomputeBests(
  store: DataStore,
  profile: UserProfile,
  saveProfile: (next: UserProfile) => void,
  workout: WorkoutLog,
): Promise<void> {
  persist(store.workouts.remove(workout.id));
  const currentBests = profile.liftBests ?? {};
  const affected = new Set<string>();
  for (const ex of workout.exercises) {
    const cur = currentBests[ex.exerciseId];
    if (!cur) continue;
    const b = bestSet(ex.sets);
    if (cur.date === workout.date || (b && b.e1rmKg >= cur.e1rmKg - 0.05)) {
      affected.add(ex.exerciseId);
    }
  }
  if (affected.size === 0) return;

  const nextBests: Record<string, LiftBest> = { ...currentBests };
  await Promise.all(
    [...affected].map(async (exerciseId) => {
      const remaining = await store.workouts.allWithExercise(exerciseId, workout.id);
      const updated = recomputeLiftBest(exerciseId, remaining);
      if (updated) nextBests[exerciseId] = updated;
      else delete nextBests[exerciseId];
    }),
  );
  saveProfile({ ...profile, liftBests: nextBests });
}
