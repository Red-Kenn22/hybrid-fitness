import type { CyclePhase } from './cycle';
import type { RunData, YogaData } from './running';

export type MovementPattern =
  | 'squat'
  | 'hinge'
  | 'lunge'
  | 'h-push'
  | 'v-push'
  | 'h-pull'
  | 'v-pull'
  | 'shoulders'
  | 'arms'
  | 'legs'
  | 'core'
  | 'carry'
  | 'conditioning';

export type Equipment = 'barbell' | 'dumbbell' | 'kettlebell' | 'machine' | 'cable' | 'bodyweight' | 'band';

/** Bundled exercise definition (src/data/exercises.json). */
export interface Exercise {
  id: string;
  name: string;
  pattern: MovementPattern;
  equipment: Equipment;
  muscles: string[];
  /** `time` exercises log seconds instead of reps. */
  mode: 'reps' | 'time';
  /** Reps/time are per side (lunges, single-arm rows…). */
  perSide?: boolean;
  /** free-exercise-db folder name → public/exercises/<media>/{0,1}.webp */
  media?: string;
  /** YouTube video id, played via youtube-nocookie.com. */
  youtube?: string;
  cues: string[];
  /** Swap candidates; filtered by gym/home at runtime. */
  alts: string[];
}

export type TrainingLocation = 'gym' | 'home';

export interface TrainingSettings {
  location: TrainingLocation;
  /** Smallest jump on a barbell (kg, total). UK gyms: 2.5 kg (1.25 kg plates each side). */
  barbellIncrementKg: number;
  /** Smallest jump per dumbbell/kettlebell (kg). */
  dumbbellIncrementKg: number;
  /** Default rest when a prescription has none (seconds). */
  defaultRestSec: number;
}

export interface Prescription {
  exerciseId: string;
  sets: number;
  repMin: number;
  repMax: number;
  restSec: number;
  /** Target RPE (1–10), shown as guidance. */
  rpe?: number;
  /** Group letter for supersets/circuits, e.g. "A" pairs A1/A2. */
  group?: string;
  note?: string;
}

export interface ProgrammeDay {
  id: string;
  name: string;
  focus: string;
  exercises: Prescription[];
  /** Optional finisher, e.g. an EMOM or AMRAP block. */
  finisher?: { kind: 'emom' | 'amrap'; minutes: number; description: string };
}

export interface Programme {
  id: string;
  name: string;
  summary: string;
  /** Short style/equipment tag shown in the programme browser (e.g. "Dumbbells, cables & light barbell"). */
  style?: string;
  daysPerWeek: number;
  level: 'beginner' | 'intermediate';
  equipment: TrainingLocation | 'either';
  sessionMinutes: number;
  days: ProgrammeDay[];
  /** True for user-created or AI-imported routines stored on the user's profile. */
  custom?: boolean;
}

/** Stored on the profile; one per active programme. */
export interface ActiveProgramme {
  programmeId: string;
  startedOn: string;
  /** Index into programme.days for the next session (wraps around). */
  nextDayIndex: number;
  location: TrainingLocation;
}

export interface LoggedSet {
  weightKg?: number;
  /** Reps, or seconds for time-mode exercises. */
  reps?: number;
  rpe?: number;
  done: boolean;
  warmup?: boolean;
}

export interface LoggedExercise {
  /** Stable key within the session (exercises can repeat). */
  key: string;
  exerciseId: string;
  /** Original prescribed exercise if swapped. */
  swappedFrom?: string;
  prescription?: Omit<Prescription, 'exerciseId'>;
  sets: LoggedSet[];
  note?: string;
}

/** Denormalised best e1RM per exercise, kept on the profile (0 extra reads for PR checks). */
export interface LiftBest {
  e1rmKg: number;
  weightKg: number;
  reps: number;
  date: string;
}

export interface SessionPR {
  exerciseId: string;
  e1rmKg: number;
  weightKg: number;
  reps: number;
}

export interface LoggedFinisher {
  kind: 'emom' | 'amrap' | 'countdown';
  minutes: number;
  description?: string;
  rounds?: number;
  completedAt: number;
}

export type WorkoutKind = 'strength' | 'run' | 'yoga';

/**
 * users/{uid}/workoutLogs/{id}. Runs and yoga reuse the same collection: their strength
 * fields are empty and the details live in `run` / `yoga`.
 */
export interface WorkoutLog {
  id: string;
  kind: WorkoutKind;
  name: string;
  programmeId?: string;
  dayId?: string;
  status: 'active' | 'completed';
  startedAt: number;
  endedAt?: number;
  /** YYYY-MM-DD of startedAt (local). */
  date: string;
  /** Top-level copy of exercise ids for the array-contains "last time" query. */
  exerciseIds: string[];
  exercises: LoggedExercise[];
  totalVolumeKg: number;
  prs: SessionPR[];
  finisher?: LoggedFinisher;
  run?: RunData;
  yoga?: YogaData;
  /** Snapshot for Phase 2b RPE-vs-cycle charts. */
  cyclePhase?: CyclePhase;
  cycleDay?: number;
  note?: string;
  updatedAt: number;
}
