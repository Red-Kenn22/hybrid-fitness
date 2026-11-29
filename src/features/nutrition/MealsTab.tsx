import { ChefHat, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useStore } from '../../app/StoreProvider';
import { Button, Chip, EmptyState, IconButton, Spinner } from '../../components/ui';
import { scaleMacros } from '../../engines/macros';
import { persist } from '../../firebase/repositories';
import { useAllRecipes, useSavedMeals } from '../../hooks/recipes';
import type { MealEntry, MealSlot, Recipe } from '../../types';
import { entriesFromSavedMeal, entryFromRecipe } from './foodActions';
import { MacroLine } from './MacroLine';

const PORTIONS = [0.5, 1, 1.5, 2];
const portion = (p: number) => (p === 0.5 ? '½' : p === 1.5 ? '1½' : `${p}`);

/** Add-food tab: saved meals (one tap adds every item) and recipes (pick a portion). */
export function MealsTab({ slot, query, onAdd }: { slot: MealSlot; query: string; onAdd: (entries: MealEntry[], label: string) => void }) {
  const store = useStore();
  const meals = useSavedMeals();
  const { all, loading } = useAllRecipes();
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [servings, setServings] = useState(1);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const q = query.trim().toLowerCase();
  const shownMeals = (meals ?? []).filter((m) => !q || m.name.toLowerCase().includes(q));
  const shownRecipes = all.filter((r) => !q || r.name.toLowerCase().includes(q));

  if (recipe) {
    const m = scaleMacros(recipe.perServing, servings);
    return (
      <div className="flex flex-col gap-3">
        <button type="button" className="min-h-11 self-start text-sm font-medium text-accent" onClick={() => setRecipe(null)}>
          ← Back to meals
        </button>
        <p className="text-lg font-bold">{recipe.name}</p>
        <div className="grid grid-cols-4 gap-2" role="group" aria-label="Portions">
          {PORTIONS.map((p) => (
            <Chip key={p} selected={servings === p} onClick={() => setServings(p)}>
              {portion(p)}
            </Chip>
          ))}
        </div>
        <div className="rounded-2xl bg-surface-2/60 p-3">
          <p className="text-2xl font-extrabold tabular-nums">{m.kcal} kcal</p>
          <MacroLine m={m} />
        </div>
        <Button block onClick={() => onAdd([entryFromRecipe(recipe, servings, slot)], recipe.name)}>
          Add {portion(servings)} {servings === 1 ? 'portion' : 'portions'}
        </Button>
      </div>
    );
  }

  if (meals === null || loading) return <Spinner />;

  return (
    <div className="flex flex-col gap-4">
      <section>
        <h3 className="mb-2 text-sm font-semibold text-muted">Saved meals</h3>
        {shownMeals.length === 0 ? (
          <p className="rounded-2xl bg-surface-2/40 p-3 text-sm text-muted">
            {meals.length ? 'No saved meals match.' : 'In the diary, use a meal’s ⋯ menu → “Save as a meal” to reuse everything you had in one tap.'}
          </p>
        ) : (
          <ul className="flex flex-col divide-y divide-border/60 overflow-hidden rounded-2xl bg-surface-2/40">
            {shownMeals.map((m) => (
              <li key={m.id} className="flex items-center">
                <button
                  type="button"
                  className="flex min-h-14 min-w-0 flex-1 items-center gap-3 px-4 py-2 text-left hover:bg-surface-2"
                  onClick={() => {
                    persist(store.savedMeals.save({ ...m, useCount: m.useCount + 1, lastUsedAt: Date.now() }));
                    onAdd(entriesFromSavedMeal(m, slot), m.name);
                  }}
                >
                  <Plus className="size-5 shrink-0 text-accent" aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{m.name}</span>
                    <span className="block truncate text-xs text-muted">{m.items.map((i) => i.name).join(', ')}</span>
                  </span>
                  <span className="shrink-0 text-right text-sm tabular-nums">
                    {m.totals.kcal}
                    <span className="block text-[11px] text-muted">kcal</span>
                  </span>
                </button>
                {confirmDelete === m.id ? (
                  <Button
                    variant="danger"
                    className="mr-1 min-h-9 px-2 text-xs"
                    onClick={() => {
                      persist(store.savedMeals.remove(m.id));
                      setConfirmDelete(null);
                    }}
                  >
                    Delete
                  </Button>
                ) : (
                  <IconButton label={`Delete saved meal ${m.name}`} onClick={() => setConfirmDelete(m.id)}>
                    <Trash2 className="size-4 text-muted" />
                  </IconButton>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h3 className="mb-2 text-sm font-semibold text-muted">Recipes</h3>
        {shownRecipes.length === 0 ? (
          <EmptyState icon={<ChefHat className="size-7" />} title="No recipes match" />
        ) : (
          <ul className="flex flex-col divide-y divide-border/60 overflow-hidden rounded-2xl bg-surface-2/40">
            {shownRecipes.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  className="flex min-h-14 w-full items-center justify-between gap-3 px-4 py-2 text-left hover:bg-surface-2"
                  onClick={() => {
                    setRecipe(r);
                    setServings(1);
                  }}
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{r.name}</span>
                    <span className="block text-xs text-muted">{r.source === 'starter' ? 'Starter recipe' : 'Your recipe'} · per portion</span>
                  </span>
                  <span className="shrink-0 text-right text-sm tabular-nums">
                    {r.perServing.kcal}
                    <span className="block text-[11px] text-muted">P {Math.round(r.perServing.proteinG)} g</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
