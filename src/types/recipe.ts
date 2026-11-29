import type { Macros, MealSlot } from './dailyLog';
import type { NutrientsPer100g } from './food';

/** UK supermarket aisles used to group the shopping list. */
export type Aisle = 'produce' | 'meat' | 'dairy' | 'bakery' | 'tins' | 'dry' | 'frozen' | 'snacks' | 'drinks' | 'other';

export type RecipeTag = 'breakfast' | 'lunch' | 'dinner' | 'snack' | 'high-protein' | 'batch' | 'veggie';

/** Ingredient with its nutrition copied in, so editing a saved food never changes a recipe. */
export interface RecipeIngredient {
  foodId?: string;
  name: string;
  grams: number;
  per100g: NutrientsPer100g;
  aisle?: Aisle;
}

/** users/{uid}/recipes/{id} (bundled starter recipes use ids starting "starter-"). */
export interface Recipe {
  id: string;
  name: string;
  servings: number;
  ingredients: RecipeIngredient[];
  steps: string[];
  tags: RecipeTag[];
  /** Denormalised per-serving macros (recomputed on every save). */
  perServing: Macros;
  prepMin?: number;
  source: 'custom' | 'starter';
  createdAt: number;
  updatedAt: number;
}

/** One planned portion: a recipe (by id) or a single food, with macros snapshotted. */
export type PlanItem =
  | { id: string; kind: 'recipe'; recipeId: string; name: string; servings: number; perServing: Macros; locked?: boolean; leftover?: boolean }
  | { id: string; kind: 'food'; foodId: string; name: string; grams: number; per100g: NutrientsPer100g; aisle?: Aisle; locked?: boolean };

/** Keyed by meal-section id; a missing key means nothing planned there. */
export type PlanDay = Partial<Record<MealSlot, PlanItem[]>>;

export interface ShoppingExtra {
  id: string;
  name: string;
  checked: boolean;
}

/** users/{uid}/mealPlans/{YYYY-Www} */
export interface MealPlan {
  id: string;
  /** Monday, YYYY-MM-DD. */
  weekStart: string;
  /** Keyed by date (YYYY-MM-DD). */
  days: Record<string, PlanDay>;
  shopping: {
    /** Shopping-list item key → ticked. */
    checked: Record<string, boolean>;
    extras: ShoppingExtra[];
  };
  updatedAt: number;
}
