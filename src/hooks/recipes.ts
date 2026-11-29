import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../app/StoreProvider';
import { STARTER_RECIPES } from '../data/recipes';
import { emptyPlan } from '../engines/mealPlanner';
import { persist } from '../firebase/repositories';
import type { MealPlan, Recipe, SavedMeal } from '../types';

/** Your recipes (Firestore / demo store). */
export function useRecipes(): Recipe[] | null {
  const store = useStore();
  const [recipes, setRecipes] = useState<Recipe[] | null>(null);
  useEffect(() => store.recipes.watchAll(setRecipes), [store]);
  return recipes;
}

/** Your recipes followed by the bundled starters, plus a lookup by id. */
export function useAllRecipes() {
  const mine = useRecipes();
  return useMemo(() => {
    const all = [...(mine ?? []), ...STARTER_RECIPES];
    const byId = new Map(all.map((r) => [r.id, r]));
    return { mine, all, get: (id: string) => byId.get(id), loading: mine === null };
  }, [mine]);
}

/**
 * Live meal plan for a week (an empty in-memory plan until something is saved) and an
 * `update` that applies a change to the latest state and writes it (fire-and-forget).
 */
export function useMealPlan(weekId: string, weekStart: string) {
  const store = useStore();
  const [plan, setPlan] = useState<MealPlan | null | undefined>(undefined);
  const latest = useRef<MealPlan | null>(null);

  useEffect(() => {
    setPlan(undefined);
    latest.current = null;
    return store.mealPlans.watch(weekId, (p) => {
      latest.current = p;
      setPlan(p);
    });
  }, [store, weekId]);

  const update = useCallback(
    (fn: (current: MealPlan) => MealPlan) => {
      const next = { ...fn(latest.current ?? emptyPlan(weekStart)), updatedAt: Date.now() };
      latest.current = next;
      setPlan(next);
      persist(store.mealPlans.save(next));
    },
    [store, weekStart],
  );

  return { plan: plan ?? emptyPlan(weekStart), loading: plan === undefined, update };
}

/** Your saved meals (groups of foods logged together), most recently used first. */
export function useSavedMeals(): SavedMeal[] | null {
  const store = useStore();
  const [meals, setMeals] = useState<SavedMeal[] | null>(null);
  useEffect(() => store.savedMeals.watchAll(setMeals), [store]);
  return meals;
}
