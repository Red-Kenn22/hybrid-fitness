/** Effort levels used by running plans. Pace targets are derived per user. */
export type RunIntensity = 'walk' | 'jog' | 'easy' | 'steady' | 'raceHalf' | 'tempo' | 'race10k' | 'interval';

/** One timed block of a run (plans are time-based so they work on a treadmill too). */
export interface RunSegment {
  label: string;
  intensity: RunIntensity;
  sec: number;
}

export interface RunSession {
  id: string;
  week: number;
  name: string;
  summary: string;
  segments: RunSegment[];
}

export interface RunProgramme {
  id: string;
  name: string;
  summary: string;
  goal: string;
  level: 'beginner' | 'intermediate';
  weeks: number;
  sessionsPerWeek: number;
  sessions: RunSession[];
}

export interface YogaSession {
  id: string;
  week: number;
  name: string;
  focus: string;
  minutes: number;
  /** YouTube id, embedded via youtube-nocookie.com. */
  youtube: string;
  channel: string;
}

export interface YogaProgramme {
  id: string;
  name: string;
  summary: string;
  weeks: number;
  sessions: YogaSession[];
}

/** Progress through a run or yoga plan (index into its flat session list). */
export interface ActivePlan {
  programmeId: string;
  startedOn: string;
  nextIndex: number;
}

export type RunMode = 'gps' | 'treadmill';
export type Chattiness = 'quiet' | 'normal' | 'chatty';

export interface RunningSettings {
  /** Recent race / time trial used to set pace targets (optional — effort cues otherwise). */
  raceDistanceM?: number;
  raceTimeSec?: number;
  voice: boolean;
  chattiness: Chattiness;
  mode: RunMode;
  plan?: ActivePlan;
}

export interface RunSplit {
  km: number;
  /** Moving time (s) when this km was reached. */
  sec: number;
}

/** Run details on a WorkoutLog with kind 'run'. */
export interface RunData {
  mode: RunMode;
  programmeId?: string;
  sessionId?: string;
  /** Planned total from the session's segments (s); absent for free runs. */
  plannedSec?: number;
  /** Elapsed time excluding pauses (s). */
  movingSec: number;
  distanceM: number;
  splits: RunSplit[];
  /** Simplified route as a flat [lat, lng, lat, lng, …] list (Firestore has no nested arrays). */
  route?: number[];
  rpe?: number;
  /** Entered after the fact rather than tracked live. */
  manual?: boolean;
  /** Imported from Health Connect (e.g. recorded on a Pixel Watch). */
  imported?: { source: 'healthConnect'; app?: string; platformId?: string };
  avgHr?: number;
  maxHr?: number;
  /** Seconds skipped ahead in the plan ("Skip block"), added to moving time for plan position. */
  planShiftSec?: number;
  /** Live-session bookkeeping so a reload can resume. */
  pausedMs: number;
  pausedAt?: number;
}

export interface YogaData {
  programmeId?: string;
  sessionId?: string;
  youtube?: string;
  minutes: number;
}
