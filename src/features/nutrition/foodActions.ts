import { macrosForGrams, scaleMacros, sumMacros } from '../../engines/macros';
import { emptyLog, finaliseLog } from '../../lib/dailyLog';
import { fetchProductByBarcode, foodIdForBarcode, type LookupResult } from '../../engines/openFoodFacts';
import { persist, type DataStore } from '../../firebase/repositories';
import { newId } from '../../lib/ids';
import type { FoodItem, MealEntry, MealSlot, PlanItem, Recipe, SavedMeal, SavedMealItem } from '../../types';

/** Build a diary entry with macros snapshotted from the food at log time. */
export function entryFromFood(food: FoodItem, grams: number, slot: MealSlot): MealEntry {
  const entry: MealEntry = {
    id: newId(),
    slot,
    source: 'food',
    foodId: food.id,
    name: food.name,
    grams: Math.round(grams * 10) / 10,
    loggedAt: Date.now(),
    ...macrosForGrams(food.per100g, grams),
  };
  if (food.brand) entry.brand = food.brand;
  return entry;
}

/** Bump Frequent Foods counters (also caches remote search results on first use). */
export function recordFoodUse(store: DataStore, food: FoodItem): void {
  persist(store.foods.save({ ...food, useCount: food.useCount + 1, lastUsedAt: Date.now() }));
}

/**
 * Cache-first barcode lookup: personal `foods/ean_{code}` → Open Food Facts → save to cache.
 */
export async function lookupBarcode(store: DataStore, cached: readonly FoodItem[], code: string): Promise<LookupResult> {
  const id = foodIdForBarcode(code);
  const local = cached.find((f) => f.id === id) ?? (await store.foods.get(id));
  if (local) return { status: 'found', food: local };
  const result = await fetchProductByBarcode(code);
  if (result.status === 'found') persist(store.foods.save(result.food));
  return result;
}

/** Live local search over the personal cache (no network). */
export function searchLocalFoods(foods: readonly FoodItem[], query: string, max = 30): FoodItem[] {
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return foods.slice(0, max);
  return foods
    .filter((f) => {
      const hay = `${f.name} ${f.brand ?? ''} ${f.barcode ?? ''}`.toLowerCase();
      return tokens.every((t) => hay.includes(t));
    })
    .slice(0, max);
}

export function frequentFoods(foods: readonly FoodItem[], max = 20): FoodItem[] {
  return foods
    .filter((f) => f.useCount > 0)
    .sort((a, b) => b.useCount - a.useCount || b.lastUsedAt - a.lastUsedAt)
    .slice(0, max);
}

/** Copy entries into another day with fresh ids (macros stay snapshotted). */
export function copyEntries(entries: readonly MealEntry[]): MealEntry[] {
  const now = Date.now();
  return entries.map((e) => ({ ...e, id: newId(), loggedAt: now }));
}

/** Diary entry for recipe portions (macros snapshotted from the recipe's per-serving values). */
export function entryFromRecipe(recipe: Pick<Recipe, 'id' | 'name' | 'perServing'>, servings: number, slot: MealSlot): MealEntry {
  return {
    id: newId(),
    slot,
    source: 'recipe',
    recipeId: recipe.id,
    name: recipe.name,
    servings,
    loggedAt: Date.now(),
    ...scaleMacros(recipe.perServing, servings),
  };
}

/** Diary entry for a meal-plan item. */
export function entryFromPlanItem(item: PlanItem, slot: MealSlot): MealEntry {
  if (item.kind === 'recipe') return entryFromRecipe({ id: item.recipeId, name: item.name, perServing: item.perServing }, item.servings, slot);
  return {
    id: newId(),
    slot,
    source: 'food',
    foodId: item.foodId,
    name: item.name,
    grams: item.grams,
    loggedAt: Date.now(),
    ...macrosForGrams(item.per100g, item.grams),
  };
}

/** Append entries to any day's log (reads it first so nothing logged there is lost). */
export async function appendToDay(store: DataStore, date: string, entries: MealEntry[]): Promise<void> {
  const current = (await store.dailyLogs.get(date)) ?? emptyLog(date);
  persist(store.dailyLogs.save(finaliseLog({ ...current, meals: [...current.meals, ...entries] })));
}

/** Snapshot diary entries as a reusable saved meal. */
export function savedMealFrom(name: string, entries: readonly MealEntry[], now = Date.now()): SavedMeal {
  const items: SavedMealItem[] = entries.map(({ id: _id, slot: _slot, loggedAt: _t, ...rest }) => rest);
  return { id: newId(), name: name.trim(), items, totals: sumMacros(entries), useCount: 0, lastUsedAt: now, createdAt: now };
}

/** Fresh diary entries for every item of a saved meal, in one section. */
export function entriesFromSavedMeal(meal: SavedMeal, slot: MealSlot, now = Date.now()): MealEntry[] {
  return meal.items.map((item) => ({ ...item, id: newId(), slot, loggedAt: now }));
}

/** Copies of entries for another day (fresh ids); `slot` moves them all into one section. */
export function copyEntriesTo(entries: readonly MealEntry[], slot?: MealSlot, now = Date.now()): MealEntry[] {
  return entries.map((e) => ({ ...e, id: newId(), loggedAt: now, ...(slot ? { slot } : {}) }));
}
