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
  activeProgrammes: string[];
  createdAt: number;
  updatedAt: number;
}
