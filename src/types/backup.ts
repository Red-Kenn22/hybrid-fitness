import type { CycleRecord } from './cycle';
import type { DailyLog, SavedMeal } from './dailyLog';
import type { FoodItem } from './food';
import type { ProgressPhoto } from './body';
import type { UserProfile } from './profile';
import type { MealPlan, Recipe } from './recipe';
import type { WorkoutLog } from './training';

/** A progress photo in a backup file: binary as base64. */
export interface BackupPhoto {
  meta: Omit<ProgressPhoto, 'thumb'> & { thumb: string; thumbType: string };
  image?: { data: string; type: string };
}

/** Everything in an account, as one JSON file. */
export interface BackupData {
  app: 'hybrid';
  version: 1;
  exportedAt: string;
  profile: UserProfile | null;
  dailyLogs: DailyLog[];
  foods: FoodItem[];
  recipes: Recipe[];
  savedMeals: SavedMeal[];
  mealPlans: MealPlan[];
  workouts: WorkoutLog[];
  cycles: CycleRecord[];
  photos: BackupPhoto[];
}
