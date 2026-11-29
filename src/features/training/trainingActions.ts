import { getProgramme } from '../../data/training';
import { getCycleStatus } from '../../engines/cycle';
import { todayKey } from '../../engines/dates';
import { persist, type DataStore } from '../../firebase/repositories';
import { newSession, sessionFromDay } from '../../lib/workouts';
import type { CycleRecord, TrainingLocation, UserProfile, WorkoutLog } from '../../types';

function cycleSnapshot(profile: UserProfile, cycles: readonly CycleRecord[] | null) {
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
  const programme = getProgramme(programmeId);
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
