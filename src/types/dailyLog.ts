export type MealSlot = 'breakfast' | 'lunch' | 'dinner' | 'snacks';

export const MEAL_SLOTS: readonly MealSlot[] = ['breakfast', 'lunch', 'dinner', 'snacks'];

export const MEAL_SLOT_LABELS: Record<MealSlot, string> = {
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
  brand?: string;
  grams?: number;
  loggedAt: number;
}

export interface DailyMetrics {
  weightKg?: number;
  steps?: number;
  waterMl?: number;
  waistCm?: number;
  hipCm?: number;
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
  updatedAt: number;
}
