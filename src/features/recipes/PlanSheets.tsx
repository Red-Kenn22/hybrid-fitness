import { ArrowLeftRight, Lock, LockOpen, NotebookPen, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { BottomSheet } from '../../components/BottomSheet';
import { Button, Chip, cx, EmptyState } from '../../components/ui';
import { formatFriendly } from '../../engines/dates';
import { scaleMacros } from '../../engines/macros';
import { itemMacros, recipeItem, roundServings, slotShares, slotTag, type GapSuggestion } from '../../engines/mealPlanner';
import { useMealSlots } from '../../lib/mealSlots';
import { useProfile } from '../../app/StoreProvider';
import { newId } from '../../lib/ids';
import type { MealSlot, PlanItem, Recipe } from '../../types';
import { MacroLine } from '../nutrition/MacroLine';

const PORTIONS = [0.5, 1, 1.5, 2, 2.5, 3];
const portionLabel = (p: number) => (p === 0.5 ? '½' : Number.isInteger(p) ? `${p}` : `${Math.floor(p)}½`);

/** Choose a recipe (filtered to the slot by default) and a portion size. */
export function PickRecipeSheet({
  slot,
  date,
  recipes,
  replacing,
  onPick,
  onClose,
}: {
  slot: MealSlot;
  date: string;
  recipes: readonly Recipe[];
  replacing: boolean;
  onPick: (item: PlanItem) => void;
  onClose: () => void;
}) {
  const { profile } = useProfile();
  const { ids, label } = useMealSlots();
  const share = slotShares(ids)[slot] ?? 0.1;
  const [showAll, setShowAll] = useState(false);
  const [chosen, setChosen] = useState<Recipe | null>(null);
  const suggestedPortion = (r: Recipe) => roundServings((profile.targets.kcal * share) / Math.max(r.perServing.kcal, 1));
  const [servings, setServings] = useState(1);
  const list = recipes.filter((r) => showAll || r.tags.includes(slotTag(slot)));

  return (
    <BottomSheet
      open
      onClose={onClose}
      title={`${replacing ? 'Swap' : 'Add to'} ${label(slot)} · ${formatFriendly(date)}`}
      footer={
        chosen && (
          <Button block onClick={() => onPick(recipeItem(chosen, servings, newId()))}>
            {replacing ? 'Swap in' : 'Add'} {chosen.name} × {portionLabel(servings)}
          </Button>
        )
      }
    >
      {chosen ? (
        <div className="flex flex-col gap-3">
          <button type="button" className="min-h-11 self-start text-sm font-medium text-accent" onClick={() => setChosen(null)}>
            ← Choose a different recipe
          </button>
          <p className="text-lg font-bold">{chosen.name}</p>
          <div className="grid grid-cols-6 gap-1.5" role="group" aria-label="Portions">
            {PORTIONS.map((p) => (
              <Chip key={p} selected={servings === p} className="px-0" onClick={() => setServings(p)}>
                {portionLabel(p)}
              </Chip>
            ))}
          </div>
          <div className="rounded-2xl bg-surface-2/60 p-3">
            <p className="text-2xl font-extrabold tabular-nums">{scaleMacros(chosen.perServing, servings).kcal} kcal</p>
            <MacroLine m={scaleMacros(chosen.perServing, servings)} />
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2 pb-2">
          <div className="flex gap-2">
            <Chip selected={!showAll} onClick={() => setShowAll(false)} className="min-h-9">
              {label(slot)} recipes
            </Chip>
            <Chip selected={showAll} onClick={() => setShowAll(true)} className="min-h-9">
              All recipes
            </Chip>
          </div>
          {list.length === 0 ? (
            <EmptyState title="No recipes tagged for this meal">Show all recipes, or tag one in the recipe editor.</EmptyState>
          ) : (
            <ul className="flex flex-col divide-y divide-border/60 overflow-hidden rounded-2xl bg-surface-2/40">
              {list.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setChosen(r);
                      setServings(suggestedPortion(r));
                    }}
                    className="flex min-h-14 w-full items-center justify-between gap-3 px-4 py-2 text-left hover:bg-surface-2"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{r.name}</span>
                      <span className="block text-xs text-muted">{r.source === 'starter' ? 'Starter' : 'Your recipe'}</span>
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
        </div>
      )}
    </BottomSheet>
  );
}

/** Adjust a planned item: portions, lock, swap, log, remove. */
export function ItemSheet({
  item,
  date,
  slot,
  recipe,
  onChange,
  onRemove,
  onSwap,
  onLog,
  onClose,
}: {
  item: PlanItem;
  date: string;
  slot: MealSlot;
  recipe?: Recipe;
  onChange: (item: PlanItem) => void;
  onRemove: () => void;
  onSwap: () => void;
  onLog: () => void;
  onClose: () => void;
}) {
  const m = itemMacros(item);
  const { label } = useMealSlots();
  return (
    <BottomSheet open onClose={onClose} title={item.name}>
      <div className="flex flex-col gap-4 pb-2">
        <p className="text-sm text-muted">
          {label(slot)} · {formatFriendly(date)}
          {item.kind === 'recipe' && item.leftover ? ' · leftovers from the night before' : ''}
        </p>
        <div className="rounded-2xl bg-surface-2/60 p-3">
          <p className="text-2xl font-extrabold tabular-nums">{m.kcal} kcal</p>
          <MacroLine m={m} />
        </div>
        {item.kind === 'recipe' && (
          <div className="grid grid-cols-6 gap-1.5" role="group" aria-label="Portions">
            {PORTIONS.map((p) => (
              <Chip key={p} selected={item.servings === p} className="px-0" onClick={() => onChange({ ...item, servings: p })}>
                {portionLabel(p)}
              </Chip>
            ))}
          </div>
        )}
        {item.kind === 'recipe' && !recipe && <p className="text-xs text-fat">This recipe has been deleted, so it won’t appear on the shopping list.</p>}
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={() => onChange({ ...item, locked: !item.locked })} aria-pressed={!!item.locked}>
            {item.locked ? <Lock className="size-4" aria-hidden="true" /> : <LockOpen className="size-4" aria-hidden="true" />}
            {item.locked ? 'Locked' : 'Lock'}
          </Button>
          <Button variant="secondary" onClick={onSwap}>
            <ArrowLeftRight className="size-4" aria-hidden="true" /> Swap
          </Button>
          <Button variant="secondary" onClick={onLog}>
            <NotebookPen className="size-4" aria-hidden="true" /> Log to diary
          </Button>
          <Button variant="danger" onClick={onRemove}>
            <Trash2 className="size-4" aria-hidden="true" /> Remove
          </Button>
        </div>
        <p className="text-xs text-muted">Locked meals stay put when you shuffle the week.</p>
      </div>
    </BottomSheet>
  );
}

/** Best options to close the rest of a day's calories / protein; added as a snack. */
export function GapSheet({
  suggestions,
  getRecipe,
  onAdd,
  onClose,
}: {
  suggestions: GapSuggestion[];
  getRecipe: (id: string) => Recipe | undefined;
  onAdd: (item: PlanItem) => void;
  onClose: () => void;
}) {
  return (
    <BottomSheet open onClose={onClose} title="Fill the gap">
      <div className="flex flex-col gap-2 pb-2">
        {suggestions.length === 0 ? (
          <EmptyState title="Nothing fits nicely">Log a few foods first. The gap filler picks from your frequent foods and snack recipes.</EmptyState>
        ) : (
          suggestions.map((s) => (
            <button
              key={`${s.kind}${s.id}`}
              type="button"
              onClick={() => {
                if (s.kind === 'recipe') {
                  const r = getRecipe(s.id);
                  if (r) onAdd(recipeItem(r, s.servings ?? 1, newId()));
                } else {
                  if (s.per100g) onAdd({ id: newId(), kind: 'food', foodId: s.id, name: s.name, grams: s.grams ?? 100, per100g: s.per100g });
                }
              }}
              className={cx('flex min-h-16 w-full items-center gap-3 rounded-2xl border border-border/60 bg-surface px-4 py-2 text-left active:scale-[0.99]')}
            >
              <Plus className="size-5 shrink-0 text-accent" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{s.name}</span>
                <span className="block text-xs text-muted">{s.kind === 'food' ? `${s.grams} g` : `${portionLabel(s.servings ?? 1)} portion${s.servings === 1 ? '' : 's'}`}</span>
              </span>
              <span className="shrink-0 text-right text-sm tabular-nums">
                +{s.macros.kcal} kcal
                <span className="block text-[11px] font-semibold text-protein">+{Math.round(s.macros.proteinG)} g protein</span>
              </span>
            </button>
          ))
        )}
        <p className="mt-1 text-xs text-muted">Suggestions come from your frequent foods and snack recipes, sized to fit what’s left.</p>
      </div>
    </BottomSheet>
  );
}
