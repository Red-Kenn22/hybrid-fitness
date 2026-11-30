import { ChevronLeft, ChevronRight, ListChecks, Lock, Plus, RotateCcw, Sparkles, Trash2, Wand2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSelectedDate } from '../../app/DateProvider';
import { useProfile, useStore } from '../../app/StoreProvider';
import { Button, Card, cx, IconButton, Spinner } from '../../components/ui';
import { addDays, formatFriendly, formatUK, isoWeekId, mondayOf } from '../../engines/dates';
import { dayTotals, fillWeek, gapSuggestions, itemMacros, slotItems, weekDates } from '../../engines/mealPlanner';
import { useMealSlots } from '../../lib/mealSlots';
import { useFoods } from '../../hooks/data';
import { useAllRecipes, useMealPlan } from '../../hooks/recipes';
import { newId } from '../../lib/ids';
import type { MealSlot, PlanDay, PlanItem } from '../../types';
import { appendToDay, entryFromPlanItem } from '../nutrition/foodActions';
import { GapSheet, ItemSheet, PickRecipeSheet } from './PlanSheets';

const portionLabel = (s: number) => (s === 0.5 ? '½' : Number.isInteger(s) ? `${s}` : `${Math.floor(s)}½`);

export function PlanView() {
  const store = useStore();
  const navigate = useNavigate();
  const { today } = useSelectedDate();
  const { profile } = useProfile();
  const targets = profile.targets;
  const { ids, label } = useMealSlots();
  const [weekStart, setWeekStart] = useState(() => mondayOf(today));
  const { plan, loading, update } = useMealPlan(isoWeekId(weekStart), weekStart);
  const { all, get, loading: recipesLoading } = useAllRecipes();
  const foods = useFoods() ?? [];
  const dates = weekDates(weekStart);
  const [picking, setPicking] = useState<{ date: string; slot: MealSlot; replaceId?: string } | null>(null);
  const [editing, setEditing] = useState<{ date: string; slot: MealSlot; item: PlanItem } | null>(null);
  const [gapFor, setGapFor] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2500);
    return () => window.clearTimeout(t);
  }, [toast]);
  useEffect(() => setConfirmClear(false), [weekStart]);

  const filledSlots = useMemo(() => dates.reduce((n, d) => n + ids.filter((s) => slotItems(plan.days[d], s).length > 0).length, 0), [plan, dates, ids]);

  const fill = (mode: 'empty' | 'replace') => {
    update((p) => fillWeek(p, { recipes: all, targets, mode, slots: ids, seed: mode === 'replace' ? Date.now() : undefined, newId }));
    setToast(mode === 'empty' ? 'Week filled. Tap any meal to change it.' : 'Shuffled. Locked meals kept.');
  };

  const setDay = (date: string, fn: (d: PlanDay) => PlanDay) =>
    update((p) => ({ ...p, days: { ...p.days, [date]: fn(p.days[date] ?? {}) } }));

  const logDay = (date: string) => {
    const day = plan.days[date];
    if (!day) return;
    const entries = Object.entries(day).flatMap(([s, items]) => (items ?? []).map((it) => entryFromPlanItem(it, s)));
    if (!entries.length) return;
    void appendToDay(store, date, entries);
    setToast(`Logged ${entries.length} item${entries.length === 1 ? '' : 's'} to ${formatFriendly(date)}`);
  };

  if (loading || recipesLoading) return <Spinner />;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-1">
        <IconButton label="Previous week" onClick={() => setWeekStart((w) => addDays(w, -7))}>
          <ChevronLeft className="size-5" />
        </IconButton>
        <p className="flex-1 text-center text-sm font-medium">
          {weekStart === mondayOf(today) ? 'This week' : weekStart === addDays(mondayOf(today), 7) ? 'Next week' : 'Week'} · from {formatUK(weekStart)}
        </p>
        <IconButton label="Next week" onClick={() => setWeekStart((w) => addDays(w, 7))}>
          <ChevronRight className="size-5" />
        </IconButton>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {filledSlots < ids.length * 7 ? (
          <Button onClick={() => fill('empty')}>
            <Wand2 className="size-4" aria-hidden="true" /> {filledSlots === 0 ? 'Fill my week' : 'Fill empty slots'}
          </Button>
        ) : (
          <Button variant="secondary" onClick={() => fill('replace')}>
            <RotateCcw className="size-4" aria-hidden="true" /> Shuffle
          </Button>
        )}
        <Button variant="secondary" onClick={() => navigate(`/food/shopping?week=${weekStart}`)} disabled={filledSlots === 0}>
          <ListChecks className="size-4" aria-hidden="true" /> Shopping list
        </Button>
      </div>
      {filledSlots === 0 && (
        <p className="-mt-2 text-xs text-muted">
          Fill my week picks recipes for every meal to hit about {targets.kcal} kcal and {targets.proteinG} g protein a day, reusing batch-cooked dinners for the next day’s lunch.
        </p>
      )}

      {dates.map((date) => {
        const day = plan.days[date];
        const t = dayTotals(day);
        const remaining = { kcal: targets.kcal - t.kcal, proteinG: targets.proteinG - t.proteinG };
        const hasItems = !!day && Object.values(day).some((items) => (items ?? []).length > 0);
        const canFillGap = hasItems && remaining.kcal >= 80 && (remaining.kcal > 150 || remaining.proteinG > 15);
        const proteinOnlyGap = hasItems && !canFillGap && remaining.proteinG > 15;
        const extraSlots = Object.keys(day ?? {}).filter((s) => !ids.includes(s) && slotItems(day, s).length > 0);
        return (
          <Card key={date} className={cx('p-0', date === today && 'border-accent/60')}>
            <div className="flex items-start justify-between gap-2 px-4 pt-3">
              <div>
                <h2 className="font-bold">
                  {formatFriendly(date)}
                  {date === today && <span className="ml-2 rounded-full bg-accent/15 px-2 py-0.5 text-[10px] font-bold text-accent uppercase">Today</span>}
                </h2>
                <p className="text-xs text-muted tabular-nums">
                  {t.kcal} / {targets.kcal} kcal · P {Math.round(t.proteinG)} / {targets.proteinG} g
                </p>
              </div>
              {hasItems && (
                <Button variant="ghost" className="min-h-9 shrink-0 px-2 text-sm" onClick={() => logDay(date)}>
                  Log day
                </Button>
              )}
            </div>
            <Bar value={t.kcal} target={targets.kcal} className="mx-4 mt-2" label="Calories" />
            <Bar value={t.proteinG} target={targets.proteinG} className="mx-4 mt-1" label="Protein" tone="protein" />

            <ul className="mt-2 divide-y divide-border/60 border-t border-border/60">
              {ids.map((slot) => {
                const items = slotItems(day, slot);
                return (
                  <li key={slot} className="flex items-center gap-2 py-1.5 pr-1 pl-4">
                    <span className="w-16 shrink-0 text-xs leading-tight font-semibold text-muted">{label(slot)}</span>
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      {items.length === 0 && <span className="text-sm text-muted/70">—</span>}
                      {items.map((it) => (
                        <button
                          key={it.id}
                          type="button"
                          onClick={() => setEditing({ date, slot, item: it })}
                          className="flex min-h-10 items-center gap-2 rounded-lg px-2 text-left hover:bg-surface-2/60"
                        >
                          <span className="line-clamp-2 min-w-0 flex-1 py-1 text-sm leading-snug">
                            {it.name}
                            {it.kind === 'recipe' && it.servings !== 1 && <span className="text-muted"> × {portionLabel(it.servings)}</span>}
                            {it.kind === 'food' && <span className="text-muted"> · {it.grams} g</span>}
                          </span>
                          {it.kind === 'recipe' && it.leftover && <span className="rounded bg-surface-2 px-1.5 text-[10px] text-muted">leftovers</span>}
                          {it.locked && <Lock className="size-3.5 text-muted" aria-label="locked" />}
                          <span className="shrink-0 text-xs text-muted tabular-nums">{itemMacros(it).kcal}</span>
                        </button>
                      ))}
                    </div>
                    <IconButton label={`Add to ${label(slot)} on ${formatFriendly(date)}`} className="text-accent" onClick={() => setPicking({ date, slot })}>
                      <Plus className="size-5" />
                    </IconButton>
                  </li>
                );
              })}
              {extraSlots.map((slot) => (
                <li key={slot} className="flex items-center gap-2 bg-surface-2/30 py-1.5 pr-3 pl-4">
                  <span className="w-16 shrink-0 text-xs leading-tight font-semibold text-muted">
                    {label(slot)}
                    <span className="block text-[10px] font-normal">removed</span>
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    {slotItems(day, slot).map((it) => (
                      <button
                        key={it.id}
                        type="button"
                        onClick={() => setEditing({ date, slot, item: it })}
                        className="flex min-h-10 items-center gap-2 rounded-lg px-2 text-left hover:bg-surface-2/60"
                      >
                        <span className="line-clamp-2 min-w-0 flex-1 py-1 text-sm leading-snug">
                          {it.name}
                          {it.kind === 'recipe' && it.servings !== 1 && <span className="text-muted"> × {portionLabel(it.servings)}</span>}
                          {it.kind === 'food' && <span className="text-muted"> · {it.grams} g</span>}
                        </span>
                        <span className="shrink-0 text-xs text-muted tabular-nums">{itemMacros(it).kcal}</span>
                      </button>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
            {canFillGap && (
              <button
                type="button"
                onClick={() => setGapFor(date)}
                className="flex min-h-11 w-full items-center gap-2 border-t border-border/60 px-4 text-left text-sm"
              >
                <Sparkles className="size-4 shrink-0 text-accent" aria-hidden="true" />
                <span className="flex-1">
                  Short by {Math.max(0, remaining.kcal)} kcal
                  {remaining.proteinG > 5 ? ` · ${Math.round(remaining.proteinG)} g protein` : ''}
                </span>
                <span className="font-semibold text-accent">Fill the gap</span>
              </button>
            )}
            {proteinOnlyGap && (
              <p className="border-t border-border/60 px-4 py-2.5 text-xs text-muted">
                Calories are on target, short by {Math.round(remaining.proteinG)} g protein — swap a meal for a higher-protein option.
              </p>
            )}
          </Card>
        );
      })}

      {filledSlots > 0 &&
        (confirmClear ? (
          <Button
            variant="danger"
            block
            onClick={() => {
              update((p) => ({ ...p, days: Object.fromEntries(dates.map((d) => [d, {}])) }));
              setConfirmClear(false);
            }}
          >
            Clear every meal this week
          </Button>
        ) : (
          <Button variant="ghost" block onClick={() => setConfirmClear(true)}>
            <Trash2 className="size-4" aria-hidden="true" /> Clear week
          </Button>
        ))}

      {picking && (
        <PickRecipeSheet
          slot={picking.slot}
          date={picking.date}
          recipes={all}
          replacing={!!picking.replaceId}
          onClose={() => setPicking(null)}
          onPick={(item) => {
            setDay(picking.date, (d) => ({
              ...d,
              [picking.slot]: picking.replaceId ? slotItems(d, picking.slot).map((x) => (x.id === picking.replaceId ? item : x)) : [...slotItems(d, picking.slot), item],
            }));
            setPicking(null);
          }}
        />
      )}
      {editing && (
        <ItemSheet
          item={editing.item}
          date={editing.date}
          slot={editing.slot}
          recipe={editing.item.kind === 'recipe' ? get(editing.item.recipeId) : undefined}
          onClose={() => setEditing(null)}
          onChange={(next) => {
            setDay(editing.date, (d) => ({ ...d, [editing.slot]: slotItems(d, editing.slot).map((x) => (x.id === next.id ? next : x)) }));
            setEditing({ ...editing, item: next });
          }}
          onRemove={() => {
            setDay(editing.date, (d) => ({ ...d, [editing.slot]: slotItems(d, editing.slot).filter((x) => x.id !== editing.item.id) }));
            setEditing(null);
          }}
          onSwap={() => {
            setPicking({ date: editing.date, slot: editing.slot, replaceId: editing.item.id });
            setEditing(null);
          }}
          onLog={() => {
            void appendToDay(store, editing.date, [entryFromPlanItem(editing.item, editing.slot)]);
            setToast(`Logged ${editing.item.name}`);
            setEditing(null);
          }}
        />
      )}
      {gapFor && (
        <GapSheet
          suggestions={gapSuggestions(
            { kcal: targets.kcal - dayTotals(plan.days[gapFor]).kcal, proteinG: targets.proteinG - dayTotals(plan.days[gapFor]).proteinG },
            foods,
            all,
          )}
          getRecipe={get}
          onClose={() => setGapFor(null)}
          onAdd={(item) => {
            const snackSlot = [...ids].reverse().find((s) => !['breakfast', 'lunch', 'dinner'].includes(s)) ?? ids[ids.length - 1] ?? 'snacks';
            setDay(gapFor, (d) => ({ ...d, [snackSlot]: [...slotItems(d, snackSlot), item] }));
            setGapFor(null);
            setToast(`Added ${item.name} to ${label(snackSlot).toLowerCase()}`);
          }}
        />
      )}

      {toast && (
        <div
          role="status"
          className="animate-fade fixed inset-x-4 z-50 mx-auto max-w-md rounded-xl bg-text px-4 py-3 text-center text-sm font-medium text-bg shadow-lg"
          style={{ bottom: 'calc(5rem + env(safe-area-inset-bottom))' }}
        >
          {toast}
        </div>
      )}
    </div>
  );
}

function Bar({ value, target, className, label, tone }: { value: number; target: number; className?: string; label: string; tone?: 'protein' }) {
  const pct = target > 0 ? Math.min(100, (value / target) * 100) : 0;
  // Over on calories is worth flagging; extra protein isn't.
  const over = tone !== 'protein' && value > target * 1.1;
  return (
    <div className={cx('h-1.5 overflow-hidden rounded-full bg-surface-2', className)} role="progressbar" aria-label={label} aria-valuenow={Math.round(value)} aria-valuemax={target}>
      <div className={cx('h-full rounded-full', over ? 'bg-fat' : tone === 'protein' ? 'bg-protein' : 'bg-accent')} style={{ width: `${pct}%` }} />
    </div>
  );
}
