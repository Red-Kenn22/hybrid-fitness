import { Copy, Plus } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useSelectedDate } from '../../app/DateProvider';
import { useProfile, useStore } from '../../app/StoreProvider';
import { ScreenHeader } from '../../components/AppShell';
import { BottomSheet } from '../../components/BottomSheet';
import { DateStrip } from '../../components/DateStrip';
import { Button, Card, IconButton, Segmented } from '../../components/ui';
import { addDays, formatUK, relativeDayLabel } from '../../engines/dates';
import { calorieBudgetState, sumMacros } from '../../engines/macros';
import { useDailyLog, useFoods } from '../../hooks/data';
import { MEAL_SLOT_LABELS, MEAL_SLOTS, type DailyLog, type MealEntry, type MealSlot } from '../../types';
import { AddFoodSheet } from './AddFoodSheet';
import { EditEntrySheet } from './EditEntrySheet';
import { copyEntries, entryFromFood, recordFoodUse } from './foodActions';
import { MacroLine } from './MacroLine';
import { PlanView } from '../recipes/PlanView';
import { RecipesView } from '../recipes/RecipesView';

type View = 'diary' | 'recipes' | 'plan';

export default function NutritionScreen() {
  const [params, setParams] = useSearchParams();
  const raw = params.get('view');
  const view: View = raw === 'recipes' || raw === 'plan' ? raw : 'diary';
  const tabs = (
    <Segmented
      value={view}
      onChange={(v) => setParams(v === 'diary' ? {} : { view: v }, { replace: true })}
      options={[
        { value: 'diary', label: 'Diary' },
        { value: 'recipes', label: 'Recipes' },
        { value: 'plan', label: 'Plan' },
      ]}
    />
  );
  if (view === 'diary') return <DiaryView tabs={tabs} />;
  return (
    <div className="flex flex-col gap-4">
      <ScreenHeader title="Food" subtitle={view === 'recipes' ? 'Recipes' : 'Meal plan'} />
      {tabs}
      {view === 'recipes' ? <RecipesView /> : <PlanView />}
    </div>
  );
}

function DiaryView({ tabs }: { tabs: ReactNode }) {
  const { date, setDate, today } = useSelectedDate();
  const { profile } = useProfile();
  const store = useStore();
  const { log, update } = useDailyLog(date);
  const foods = useFoods() ?? [];
  const [addSlot, setAddSlot] = useState<MealSlot | null>(null);
  const [lastSlot, setLastSlot] = useState<MealSlot>('breakfast');
  const [editing, setEditing] = useState<MealEntry | null>(null);
  const [copyOpen, setCopyOpen] = useState(false);
  const [yesterday, setYesterday] = useState<DailyLog | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2500);
    return () => window.clearTimeout(id);
  }, [toast]);

  const addEntry = (entry: MealEntry) => update((l) => ({ ...l, meals: [...l.meals, entry] }));

  const openCopy = async () => {
    const prev = await store.dailyLogs.get(addDays(date, -1));
    setYesterday(prev);
    setCopyOpen(true);
  };

  const doCopy = (mode: 'append' | 'replace') => {
    if (!yesterday) return;
    const copied = copyEntries(yesterday.meals);
    update((l) => ({ ...l, meals: mode === 'replace' ? copied : [...l.meals, ...copied] }));
    setCopyOpen(false);
    setToast(`Copied ${copied.length} item${copied.length === 1 ? '' : 's'} from ${relativeDayLabel(addDays(date, -1), today).toLowerCase()}`);
  };

  const remaining = profile.targets.kcal - log.totals.kcal;
  const budgetState = calorieBudgetState(log.totals.kcal, profile.targets.kcal);

  return (
    <div className="flex flex-col gap-4">
      <ScreenHeader
        title="Food"
        subtitle={`${relativeDayLabel(date, today)} · ${formatUK(date)}`}
        actions={
          <IconButton label="Copy previous day" onClick={() => void openCopy()}>
            <Copy className="size-5" />
          </IconButton>
        }
      />
      {tabs}
      <DateStrip selected={date} onSelect={setDate} />

      <Card className="sticky top-0 z-20 flex items-center justify-between gap-3 py-3">
        <div>
          <p className="text-2xl font-extrabold tabular-nums">
            {log.totals.kcal}
            <span className="text-sm font-medium text-muted"> / {profile.targets.kcal} kcal</span>
          </p>
          <MacroLine m={log.totals} />
        </div>
        <div className="text-right">
          <p
            className={`text-lg font-bold tabular-nums ${
              budgetState === 'over' ? 'text-danger' : budgetState === 'near' ? 'text-fat' : 'text-accent'
            }`}
          >
            {Math.abs(remaining)}
          </p>
          <p className="text-xs text-muted">{remaining < 0 ? 'kcal over' : 'kcal left'}</p>
        </div>
      </Card>

      {MEAL_SLOTS.map((slot) => {
        const entries = log.meals.filter((m) => m.slot === slot);
        const t = sumMacros(entries);
        return (
          <Card key={slot} className="p-0">
            <div className="flex items-center justify-between gap-2 py-1 pr-1 pl-4">
              <div>
                <h2 className="font-bold">{MEAL_SLOT_LABELS[slot]}</h2>
                <p className="text-xs text-muted tabular-nums">{entries.length ? `${t.kcal} kcal · P ${t.proteinG} C ${t.carbsG} F ${t.fatG}` : 'Nothing logged'}</p>
              </div>
              <IconButton
                label={`Add to ${MEAL_SLOT_LABELS[slot]}`}
                className="text-accent"
                onClick={() => {
                  setAddSlot(slot);
                  setLastSlot(slot);
                }}
              >
                <Plus className="size-6" />
              </IconButton>
            </div>
            {entries.length > 0 && (
              <ul className="divide-y divide-border/60 border-t border-border/60">
                {entries.map((e) => (
                  <li key={e.id}>
                    <button
                      type="button"
                      onClick={() => setEditing(e)}
                      className="flex min-h-14 w-full items-center justify-between gap-3 px-4 py-2 text-left hover:bg-surface-2/50"
                    >
                      <span className="min-w-0">
                        <span className="block truncate">{e.name}</span>
                        <span className="block truncate text-xs text-muted">
                          {[e.grams !== undefined ? `${e.grams} g` : e.servings !== undefined ? `${e.servings} ${e.servings === 1 ? 'portion' : 'portions'}` : e.source === 'quick' ? 'Quick add' : null, e.brand].filter(Boolean).join(' · ')}
                        </span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block font-semibold tabular-nums">{e.kcal}</span>
                        <MacroLine m={e} className="gap-1.5 text-[10px] text-muted" />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        );
      })}

      <AddFoodSheet
        open={addSlot !== null}
        slot={addSlot ?? lastSlot}
        foods={foods}
        onClose={() => setAddSlot(null)}
        onAddFood={(food, grams, slot) => {
          addEntry(entryFromFood(food, grams, slot));
          recordFoodUse(store, food);
          setToast(`Added ${food.name}`);
        }}
        onAddEntry={(entry) => {
          addEntry(entry);
          setToast(`Added ${entry.kcal} kcal`);
        }}
      />

      <EditEntrySheet
        entry={editing}
        onClose={() => setEditing(null)}
        onSave={(entry) => {
          update((l) => ({ ...l, meals: l.meals.map((m) => (m.id === entry.id ? entry : m)) }));
          setEditing(null);
        }}
        onDelete={(id) => {
          update((l) => ({ ...l, meals: l.meals.filter((m) => m.id !== id) }));
          setEditing(null);
        }}
      />

      <BottomSheet open={copyOpen} onClose={() => setCopyOpen(false)} title="Copy previous day">
        {yesterday && yesterday.meals.length > 0 ? (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-muted">
              {formatUK(addDays(date, -1))}: {yesterday.meals.length} items, {yesterday.totals.kcal} kcal.
            </p>
            {log.meals.length > 0 ? (
              <>
                <Button block onClick={() => doCopy('append')}>
                  Add to this day’s {log.meals.length} items
                </Button>
                <Button variant="secondary" block onClick={() => doCopy('replace')}>
                  Replace this day’s items
                </Button>
              </>
            ) : (
              <Button block onClick={() => doCopy('append')}>
                Copy all meals
              </Button>
            )}
          </div>
        ) : (
          <p className="pb-4 text-sm text-muted">Nothing was logged on {formatUK(addDays(date, -1))}.</p>
        )}
      </BottomSheet>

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
