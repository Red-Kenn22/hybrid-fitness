import { CalendarPlus, Check, Copy, Pencil } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSelectedDate } from '../../app/DateProvider';
import { useStore } from '../../app/StoreProvider';
import { BottomSheet } from '../../components/BottomSheet';
import { Button, Chip, Segmented } from '../../components/ui';
import { addDays, formatFriendly, isoWeekId, mondayOf, relativeDayLabel } from '../../engines/dates';
import { scaleMacros } from '../../engines/macros';
import { recipeItem, SLOT_TAG, weekDates } from '../../engines/mealPlanner';
import { TAG_LABELS } from '../../data/recipes';
import { useMealPlan } from '../../hooks/recipes';
import { newId } from '../../lib/ids';
import { MEAL_SLOT_LABELS, MEAL_SLOTS, type MealSlot, type Recipe } from '../../types';
import { appendToDay, entryFromRecipe } from '../nutrition/foodActions';
import { MacroLine } from '../nutrition/MacroLine';

const PORTIONS = [0.5, 1, 1.5, 2];

const defaultSlot = (r: Recipe): MealSlot => MEAL_SLOTS.find((s) => r.tags.includes(SLOT_TAG[s])) ?? 'dinner';

/** Recipe detail: macros, ingredients, method; log a portion or add it to the plan. */
export function RecipeSheet({ recipe, onClose }: { recipe: Recipe; onClose: () => void }) {
  const navigate = useNavigate();
  const store = useStore();
  const { date, today } = useSelectedDate();
  const [mode, setMode] = useState<'view' | 'log' | 'plan'>('view');
  const [servings, setServings] = useState(1);
  const [slot, setSlot] = useState<MealSlot>(defaultSlot(recipe));
  const [done, setDone] = useState<string | null>(null);
  const m = scaleMacros(recipe.perServing, servings);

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
          <Button
            block
            onClick={() => {
              void appendToDay(store, date, [entryFromRecipe(recipe, servings, slot)]);
              setDone(`Logged to ${MEAL_SLOT_LABELS[slot]}, ${relativeDayLabel(date, today).toLowerCase()}`);
            }}
          >
            Log {servings} {servings === 1 ? 'portion' : 'portions'} to {MEAL_SLOT_LABELS[slot]}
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
                <Chip key={p} selected={servings === p} className="flex-1" onClick={() => setServings(p)}>
                  {p === 0.5 ? '½' : p === 1.5 ? '1½' : p}
                </Chip>
              ))}
            </div>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Meal">
              {MEAL_SLOTS.map((s) => (
                <Chip key={s} selected={slot === s} onClick={() => setSlot(s)}>
                  {MEAL_SLOT_LABELS[s]}
                </Chip>
              ))}
            </div>
            {mode === 'log' && <p className="text-xs text-muted">Logs to {relativeDayLabel(date, today).toLowerCase()} ({formatFriendly(date)}). Change the day on the Diary tab.</p>}
            {mode === 'plan' && !done && <PlanPicker recipe={recipe} servings={servings} slot={slot} today={today} onAdded={setDone} />}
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

        <section>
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

function PlanPicker({ recipe, servings, slot, today, onAdded }: { recipe: Recipe; servings: number; slot: MealSlot; today: string; onAdded: (msg: string) => void }) {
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
            const dayPlan = days[pickedDay] ?? { breakfast: [], lunch: [], dinner: [], snacks: [] };
            days[pickedDay] = { ...dayPlan, [slot]: [...dayPlan[slot], recipeItem(recipe, servings, newId())] };
            return { ...p, days };
          });
          onAdded(`Added to ${formatFriendly(pickedDay)} · ${MEAL_SLOT_LABELS[slot]}`);
        }}
      >
        Add to {formatFriendly(pickedDay)}
      </Button>
    </div>
  );
}
