import { CalendarPlus, Check, Copy, Pencil, Plus, RotateCcw, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSelectedDate } from '../../app/DateProvider';
import { useStore } from '../../app/StoreProvider';
import { BottomSheet } from '../../components/BottomSheet';
import { Button, Chip, cx, parseNum, Segmented } from '../../components/ui';
import { addDays, dayPhrase, formatFriendly, isoWeekId, mondayOf } from '../../engines/dates';
import { macrosForGrams, scaleMacros } from '../../engines/macros';
import { perServing, recipeItem, recipeTotals, slotTag, weekDates } from '../../engines/mealPlanner';
import { persist } from '../../firebase/repositories';
import { useFoods } from '../../hooks/data';
import { AddFoodSheet } from '../nutrition/AddFoodSheet';
import { TAG_LABELS } from '../../data/recipes';
import { useMealPlan } from '../../hooks/recipes';
import { newId } from '../../lib/ids';
import { SlotChips } from '../../components/SlotChips';
import { useMealSlots } from '../../lib/mealSlots';
import type { MealEntry, MealSlot, Recipe, RecipeIngredient } from '../../types';
import { appendToDay, entryFromRecipe } from '../nutrition/foodActions';
import { MacroLine } from '../nutrition/MacroLine';

const PORTIONS = [0.5, 1, 1.5, 2];

const defaultSlot = (r: Recipe, ids: readonly MealSlot[]): MealSlot => ids.find((s) => r.tags.includes(slotTag(s))) ?? 'dinner';

/** The recipe's ingredients scaled to the portions being logged (whole grams). */
const scaledIngredients = (r: Recipe, servings: number): RecipeIngredient[] =>
  r.ingredients.map((i) => ({ ...i, grams: Math.round((i.grams * servings) / r.servings) }));

/** Recipe detail: macros, ingredients, method; log a portion or add it to the plan. */
export function RecipeSheet({ recipe, onClose }: { recipe: Recipe; onClose: () => void }) {
  const navigate = useNavigate();
  const store = useStore();
  const { date, today } = useSelectedDate();
  const { ids, label } = useMealSlots();
  const [mode, setMode] = useState<'view' | 'log' | 'plan'>('view');
  const [servings, setServings] = useState(1);
  const [slot, setSlot] = useState<MealSlot>(() => defaultSlot(recipe, ids));
  const [done, setDone] = useState<string | null>(null);
  // Log mode: ingredients for exactly what's being eaten, editable for this meal only.
  const foods = useFoods() ?? [];
  const [ings, setIngs] = useState<RecipeIngredient[]>(() => scaledIngredients(recipe, 1));
  const [edited, setEdited] = useState(false);
  // Keep the user's edited baseline so toggling portions doesn't accumulate rounding drift.
  const editBaseRef = useRef<{ servings: number; ings: RecipeIngredient[] } | null>(null);
  const [rowsVersion, setRowsVersion] = useState(0);
  const [adding, setAdding] = useState(false);
  const [saveBack, setSaveBack] = useState(false);
  const m = mode === 'log' && edited ? recipeTotals(ings) : scaleMacros(recipe.perServing, servings);
  const nonZeroIngs = ings.filter((i) => i.grams > 0);

  const changeServings = (p: number) => {
    if (edited && editBaseRef.current) {
      const base = editBaseRef.current;
      setIngs(base.ings.map((i) => ({ ...i, grams: Math.round((i.grams * p) / base.servings) })));
    } else {
      setIngs(scaledIngredients(recipe, p));
    }
    setServings(p);
    setRowsVersion((v) => v + 1);
  };
  const editIngs = (fn: (cur: RecipeIngredient[]) => RecipeIngredient[]) => {
    setIngs((cur) => {
      const next = fn(cur);
      editBaseRef.current = { servings, ings: next };
      return next;
    });
    setEdited(true);
  };
  const resetIngs = () => {
    setIngs(scaledIngredients(recipe, servings));
    editBaseRef.current = null;
    setEdited(false);
    setSaveBack(false);
    setRowsVersion((v) => v + 1);
  };

  const logIt = () => {
    const base = entryFromRecipe(recipe, servings, slot);
    const entry: MealEntry = edited ? { ...base, name: `${recipe.name} (edited)`, ...recipeTotals(nonZeroIngs) } : base;
    void appendToDay(store, date, [entry]);
    let extra = '';
    if (edited && saveBack && nonZeroIngs.length > 0) {
      // Store the edits back at the recipe's own portion count, omitting 0 g rows.
      const ingredients = nonZeroIngs.map((i) => ({ ...i, grams: Math.round(((i.grams * recipe.servings) / servings) * 10) / 10 }));
      const now = Date.now();
      if (recipe.source === 'custom') {
        persist(store.recipes.save({ ...recipe, ingredients, perServing: perServing(ingredients, recipe.servings), updatedAt: now }));
        extra = ' · recipe updated';
      } else {
        persist(
          store.recipes.save({ ...recipe, id: newId(), name: `${recipe.name} (my version)`, ingredients, perServing: perServing(ingredients, recipe.servings), source: 'custom', createdAt: now, updatedAt: now }),
        );
        extra = ' · saved as your version';
      }
    }
    setDone(`Logged to ${label(slot)}, ${dayPhrase(date, today)}${extra}`);
  };

  return (
    <BottomSheet
      open
      onClose={onClose}
      title={recipe.name}
      footer={
        done ? (
          <Button block variant="secondary" onClick={onClose}>
            <Check className="size-4" aria-hidden="true" /> {done}
          </Button>
        ) : mode === 'view' ? (
          <div className="grid grid-cols-2 gap-2">
            <Button onClick={() => setMode('log')}>Log it</Button>
            <Button variant="secondary" onClick={() => setMode('plan')}>
              <CalendarPlus className="size-4" aria-hidden="true" /> Add to plan
            </Button>
          </div>
        ) : mode === 'log' ? (
          <Button block onClick={logIt} disabled={nonZeroIngs.length === 0}>
            Log {servings} {servings === 1 ? 'portion' : 'portions'} to {label(slot)}
          </Button>
        ) : null
      }
    >
      <div className="flex flex-col gap-4">
        <div className="rounded-2xl bg-surface-2/60 p-4">
          <p className="text-3xl font-extrabold tabular-nums">
            {m.kcal} <span className="text-base font-medium text-muted">kcal {servings === 1 ? 'per portion' : `for ${servings} portions`}</span>
          </p>
          <MacroLine m={m} className="mt-1" />
          <p className="mt-2 text-xs text-muted">
            Makes {recipe.servings} {recipe.servings === 1 ? 'portion' : 'portions'}
            {recipe.prepMin ? ` · about ${recipe.prepMin} min` : ''}
            {recipe.source === 'starter' ? ' · starter recipe' : ''}
          </p>
        </div>

        {mode !== 'view' && (
          <div className="flex flex-col gap-3">
            <div className="flex gap-2" role="group" aria-label="Portions">
              {PORTIONS.map((p) => (
                <Chip key={p} selected={servings === p} className="flex-1" onClick={() => changeServings(p)}>
                  {p === 0.5 ? '½' : p === 1.5 ? '1½' : p}
                </Chip>
              ))}
            </div>
            <SlotChips value={slot} onChange={setSlot} />
            {mode === 'log' && <p className="text-xs text-muted">Logs to {dayPhrase(date, today)}. Change the day on the Diary tab.</p>}
            {mode === 'plan' && !done && <PlanPicker recipe={recipe} servings={servings} slot={slot} slotLabel={label(slot)} today={today} onAdded={setDone} />}
          </div>
        )}

        {recipe.tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {recipe.tags.map((t) => (
              <span key={t} className="rounded-full bg-surface-2 px-2.5 py-1 text-xs font-medium text-muted">
                {TAG_LABELS[t]}
              </span>
            ))}
          </div>
        )}

        {mode === 'log' && !done && (
          <section aria-labelledby="log-ingredients">
            <div className="mb-1 flex items-center justify-between gap-2">
              <h3 id="log-ingredients" className="text-sm font-semibold text-muted">
                What you’re having ({servings} {servings === 1 ? 'portion' : 'portions'})
              </h3>
              {edited && (
                <button type="button" onClick={resetIngs} className="inline-flex min-h-9 items-center gap-1 text-xs font-medium text-accent">
                  <RotateCcw className="size-3.5" aria-hidden="true" /> Reset
                </button>
              )}
            </div>
            <p className="mb-2 text-xs text-muted">Change amounts, remove or add ingredients for this meal.</p>
            <ul className="mb-2 flex flex-col divide-y divide-border/60 overflow-hidden rounded-2xl border border-border/60">
              {ings.map((ing, k) => (
                <li key={`${rowsVersion}-${k}-${ing.name}`} className="flex items-center gap-2 py-1.5 pr-1 pl-3">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{ing.name}</span>
                    <span className="block text-xs text-muted tabular-nums">{macrosForGrams(ing.per100g, ing.grams).kcal} kcal</span>
                  </span>
                  <label className="flex min-h-11 items-center rounded-xl border border-border bg-surface-2/60 px-2 focus-within:border-accent">
                    <span className="sr-only">{ing.name} grams</span>
                    <input
                      inputMode="decimal"
                      defaultValue={String(ing.grams)}
                      onFocus={(e) => e.currentTarget.select()}
                      onChange={(e) => {
                        const g = parseNum(e.target.value);
                        editIngs((cur) => cur.map((x, j) => (j === k ? { ...x, grams: g && g > 0 ? g : 0 } : x)));
                      }}
                      className="w-14 bg-transparent text-right tabular-nums outline-none"
                    />
                    <span className="pl-1 text-xs text-muted">g</span>
                  </label>
                  <button
                    type="button"
                    aria-label={`Remove ${ing.name}`}
                    onClick={() => {
                      editIngs((cur) => cur.filter((_, j) => j !== k));
                      setRowsVersion((v) => v + 1);
                    }}
                    className="inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-surface-2"
                  >
                    <X className="size-4" />
                  </button>
                </li>
              ))}
              {ings.length === 0 && <li className="p-3 text-sm text-muted">No ingredients. Add one, or tap Reset.</li>}
            </ul>
            <Button variant="secondary" block onClick={() => setAdding(true)}>
              <Plus className="size-4" aria-hidden="true" /> Add ingredient
            </Button>
            {edited && (
              <label className={cx('mt-3 flex min-h-11 items-center gap-3 rounded-xl px-1 text-sm')}>
                <input type="checkbox" checked={saveBack} onChange={(e) => setSaveBack(e.target.checked)} className="size-5 accent-[var(--accent)]" />
                {recipe.source === 'custom' ? 'Also update the recipe with these changes' : 'Save these changes as my own version of the recipe'}
              </label>
            )}
            <AddFoodSheet
              open={adding}
              slot={slot}
              foods={foods}
              mode="ingredient"
              onClose={() => setAdding(false)}
              onAddFood={(food, grams) => {
                editIngs((cur) => [...cur, { foodId: food.id, name: food.name, grams: Math.round(grams), per100g: food.per100g }]);
                setRowsVersion((v) => v + 1);
              }}
            />
          </section>
        )}

        <section className={mode === 'log' && !done ? 'hidden' : undefined}>
          <h3 className="mb-1 text-sm font-semibold text-muted">Ingredients ({recipe.servings} {recipe.servings === 1 ? 'portion' : 'portions'})</h3>
          <ul className="flex flex-col gap-1 text-sm">
            {recipe.ingredients.map((i, k) => (
              <li key={k} className="flex justify-between gap-2">
                <span className="truncate">{i.name}</span>
                <span className="shrink-0 text-muted tabular-nums">{i.grams} g</span>
              </li>
            ))}
          </ul>
        </section>

        {recipe.steps.length > 0 && (
          <section>
            <h3 className="mb-1 text-sm font-semibold text-muted">Method</h3>
            <ol className="flex list-decimal flex-col gap-1 pl-5 text-sm">
              {recipe.steps.map((s, k) => (
                <li key={k}>{s}</li>
              ))}
            </ol>
          </section>
        )}

        <Button
          variant="ghost"
          block
          onClick={() => navigate(recipe.source === 'starter' ? `/food/recipes/new?from=${recipe.id}` : `/food/recipes/${recipe.id}`)}
        >
          {recipe.source === 'starter' ? <Copy className="size-4" aria-hidden="true" /> : <Pencil className="size-4" aria-hidden="true" />}
          {recipe.source === 'starter' ? 'Save a copy to edit' : 'Edit recipe'}
        </Button>
      </div>
    </BottomSheet>
  );
}

function PlanPicker({ recipe, servings, slot, slotLabel, today, onAdded }: { recipe: Recipe; servings: number; slot: MealSlot; slotLabel: string; today: string; onAdded: (msg: string) => void }) {
  const [week, setWeek] = useState<'this' | 'next'>('this');
  const weekStart = week === 'this' ? mondayOf(today) : addDays(mondayOf(today), 7);
  const { update } = useMealPlan(isoWeekId(weekStart), weekStart);
  const dates = weekDates(weekStart);
  const [day, setDay] = useState(dates.includes(today) ? today : dates[0]!);
  const pickedDay = dates.includes(day) ? day : dates[0]!;

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-border/60 p-3">
      <Segmented
        value={week}
        onChange={setWeek}
        options={[
          { value: 'this', label: 'This week' },
          { value: 'next', label: 'Next week' },
        ]}
      />
      <div className="grid grid-cols-7 gap-1" role="group" aria-label="Day">
        {dates.map((d) => (
          <button
            key={d}
            type="button"
            aria-pressed={d === pickedDay}
            onClick={() => setDay(d)}
            className={`min-h-11 rounded-xl text-xs font-semibold ${d === pickedDay ? 'bg-accent text-accent-ink' : 'bg-surface-2'}`}
          >
            {formatFriendly(d).split(' ')[0]}
            <span className="block text-[10px] font-normal">{d.slice(8)}</span>
          </button>
        ))}
      </div>
      <Button
        block
        onClick={() => {
          update((p) => {
            const days = { ...p.days };
            const dayPlan = days[pickedDay] ?? {};
            days[pickedDay] = { ...dayPlan, [slot]: [...(dayPlan[slot] ?? []), recipeItem(recipe, servings, newId())] };
            return { ...p, days };
          });
          onAdded(`Added to ${formatFriendly(pickedDay)} · ${slotLabel}`);
        }}
      >
        Add to {formatFriendly(pickedDay)}
      </Button>
    </div>
  );
}
