import type { BodySettings } from './body';
import type { Aisle } from './recipe';
import type { MealSlotConfig } from './dailyLog';
import type { ActivePlan, RunningSettings } from './running';
import type { ActiveProgramme, LiftBest, Programme, TrainingSettings } from './training';

export type Sex = 'male' | 'female';

export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'very' | 'athlete';

export type Goal = 'fatLossAggressive' | 'fatLoss' | 'maintain' | 'leanBulk';

export interface Biometrics {
  /** Sex used by the Mifflin-St Jeor equation. */
  sex: Sex;
  /** YYYY-MM-DD */
  birthDate: string;
  heightCm: number;
  weightKg: number;
  activity: ActivityLevel;
  goal: Goal;
  /** Grams of protein per kg bodyweight (default 1.8). */
  proteinPerKg: number;
}

export interface MacroTargets {
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fibreG: number;
  waterMl: number;
  steps: number;
}

export interface HabitConfig {
  id: string;
  label: string;
}

export interface CycleSettings {
  enabled: boolean;
  defaultCycleLength: number;
  defaultPeriodLength: number;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  onboarded: boolean;
  biometrics: Biometrics;
  targets: MacroTargets;
  /** True once the user has manually edited targets away from the calculated values. */
  targetsOverridden: boolean;
  habitsConfig: HabitConfig[];
  cycleSettings: CycleSettings;
  activeProgrammes: ActiveProgramme[];
  /** Optional for profiles created before Phase 2 — read via trainingSettings(). */
  training?: TrainingSettings;
  /** exerciseId → best e1RM so far; updated when a workout is finished. */
  liftBests?: Record<string, LiftBest>;
  /** Measurement sites + photo privacy — read via bodySettings(). */
  body?: BodySettings;
  /** Pace targets, voice coaching and the active running plan — read via runningSettings(). */
  running?: RunningSettings;
  yoga?: { plan?: ActivePlan };
  /** Shopping-list aisle overrides, keyed by lower-case ingredient name. */
  aisles?: Record<string, Aisle>;
  /** Custom diary sections in order (main meals always included) — read via mealSlots(). */
  mealSlots?: MealSlotConfig[];
  /** User-created or AI-imported strength routines. */
  customProgrammes?: Programme[];
  createdAt: number;
  updatedAt: number;
}
