import type { BodyMeasurements } from './body';

/**
 * Diary section id. The defaults are breakfast / lunch / dinner / snacks; users can add
 * more snack sections (ids like "snack-am") — see src/lib/mealSlots.ts.
 */
export type MealSlot = string;

export interface MealSlotConfig {
  id: MealSlot;
  label: string;
}

/** Default sections (used when the profile has no custom layout). */
export const MEAL_SLOTS: readonly MealSlot[] = ['breakfast', 'lunch', 'dinner', 'snacks'];

export const MEAL_SLOT_LABELS: Partial<Record<MealSlot, string>> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snacks: 'Snacks',
};

export interface Macros {
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fibreG: number;
}

/**
 * A diary entry. Macros are snapshotted at log time so editing a food later
 * never rewrites history.
 */
export interface MealEntry extends Macros {
  id: string;
  slot: MealSlot;
  source: 'food' | 'quick' | 'recipe';
  name: string;
  foodId?: string;
  recipeId?: string;
  brand?: string;
  grams?: number;
  /** Recipe portions (recipe entries). */
  servings?: number;
  loggedAt: number;
}

export interface DailyMetrics {
  weightKg?: number;
  steps?: number;
  waterMl?: number;
  /** Body circumferences in cm (read via bodyOf(), which also folds in the legacy fields). */
  body?: BodyMeasurements;
  /** @deprecated Phase 1 field — migrated into `body.waist`. */
  waistCm?: number;
  /** @deprecated Phase 1 field — migrated into `body.hips`. */
  hipCm?: number;
  /** True when weightKg came from Health Connect (a manual weigh-in always replaces it). */
  weightFromHealth?: boolean;
}

/** A day's summary from Health Connect (watch / scale), kept apart from what you typed. */
export interface HealthDay {
  steps?: number;
  /** Minutes asleep for the night ending on this day. */
  sleepMin?: number;
  sleepStart?: string;
  sleepEnd?: string;
  restingHr?: number;
  syncedAt: number;
}

/** One remembered item of a saved meal (diary entry minus its id/slot/time). */
export type SavedMealItem = Omit<MealEntry, 'id' | 'slot' | 'loggedAt'>;

/** users/{uid}/savedMeals/{id}: a group of foods logged together, re-addable in one tap. */
export interface SavedMeal {
  id: string;
  name: string;
  items: SavedMealItem[];
  totals: Macros;
  useCount: number;
  lastUsedAt: number;
  createdAt: number;
}

export type FlowIntensity = 'spotting' | 'light' | 'medium' | 'heavy';

export interface CycleCheckIn {
  flow?: FlowIntensity;
  symptoms: string[];
  /** 1 (drained) – 5 (great) */
  energy?: number;
}

export interface DailyLog {
  /** YYYY-MM-DD, also the document id. */
  date: string;
  meals: MealEntry[];
  totals: Macros;
  metrics: DailyMetrics;
  habits: Record<string, boolean>;
  cycle?: CycleCheckIn;
  /** True when `metrics.body` has at least one value — lets Firestore fetch only measured days. */
  hasBody?: boolean;
  /** Synced from Health Connect in the Android app. */
  health?: HealthDay;
  updatedAt: number;
}
