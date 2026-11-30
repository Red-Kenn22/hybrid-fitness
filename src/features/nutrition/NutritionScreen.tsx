import { BookmarkPlus, CalendarPlus, Copy, MoreHorizontal, Plus, SlidersHorizontal } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useSelectedDate } from '../../app/DateProvider';
import { useProfile, useStore } from '../../app/StoreProvider';
import { ScreenHeader } from '../../components/AppShell';
import { BottomSheet } from '../../components/BottomSheet';
import { DateStrip } from '../../components/DateStrip';
import { Button, Card, IconButton, Segmented } from '../../components/ui';
import { addDays, dayPhrase, formatUK, relativeDayLabel } from '../../engines/dates';
import { calorieBudgetState, sumMacros } from '../../engines/macros';
import { persist } from '../../firebase/repositories';
import { useDailyLog, useFoods } from '../../hooks/data';
import { emptyLog, finaliseLog } from '../../lib/dailyLog';
import type { DailyLog, MealEntry, MealSlot } from '../../types';
import { SwipeRow } from '../../components/SwipeRow';
import { useMealSlots } from '../../lib/mealSlots';
import { CopyToSheet, MealSlotsSheet, SaveMealSheet } from './DiarySheets';
import { AddFoodSheet, type Tab as AddTab } from './AddFoodSheet';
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
  const dateRef = useRef(date);
  dateRef.current = date;
  const { profile } = useProfile();
  const store = useStore();
  const { log, update } = useDailyLog(date);
  const foods = useFoods() ?? [];
  const { slots, label } = useMealSlots();
  const [addSlot, setAddSlot] = useState<MealSlot | null>(null);
  const [lastSlot, setLastSlot] = useState<MealSlot>('breakfast');
  const [editing, setEditing] = useState<MealEntry | null>(null);
  const [copyOpen, setCopyOpen] = useState(false);
  const [yesterday, setYesterday] = useState<DailyLog | null>(null);
  const [toast, setToast] = useState<{ text: string; undo?: () => void } | null>(null);
  const [sectionMenu, setSectionMenu] = useState<MealSlot | null>(null);
  const [copying, setCopying] = useState<{ entries: MealEntry[]; title: string } | null>(null);
  const [saving, setSaving] = useState<MealSlot | null>(null);
  const [slotsOpen, setSlotsOpen] = useState(false);
  const [addTab, setAddTab] = useState<AddTab | undefined>(undefined);
  const [params, setParams] = useSearchParams();

  // Home-screen shortcuts: #/food?add=1 or ?add=scan opens Add food for the meal around now.
  useEffect(() => {
    const add = params.get('add');
    if (!add) return;
    setAddTab(add === 'scan' ? 'scan' : 'search');
    setAddSlot(slotForNow(slots.map((s) => s.id)));
    setParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), toast.undo ? 5000 : 2500);
    return () => window.clearTimeout(id);
  }, [toast]);

  const say = (text: string) => setToast({ text });
  const addEntries = (entries: MealEntry[]) => update((l) => ({ ...l, meals: [...l.meals, ...entries] }));

  const deleteEntry = (entry: MealEntry) => {
    const entryDate = date;
    update((l) => ({ ...l, meals: l.meals.filter((m) => m.id !== entry.id) }));
    setToast({
      text: `Deleted ${entry.name}`,
      undo: () => {
        if (dateRef.current === entryDate) {
          update((l) => (l.meals.some((m) => m.id === entry.id) ? l : { ...l, meals: [...l.meals, entry] }));
        } else {
          void store.dailyLogs.getChecked(entryDate).then((existing) => {
            if (existing === undefined) return;
            const base = existing ?? emptyLog(entryDate);
            if (base.meals.some((m) => m.id === entry.id)) return;
            persist(store.dailyLogs.save(finaliseLog({ ...base, meals: [...base.meals, entry] })));
          });
        }
      },
    });
  };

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
    say(`Copied ${copied.length} item${copied.length === 1 ? '' : 's'} from ${dayPhrase(addDays(date, -1), today)}`);
  };

  // Your sections in order, then any section that has entries but was since removed.
  const sectionIds = [...slots.map((s) => s.id), ...[...new Set(log.meals.map((m) => m.slot))].filter((id) => !slots.some((s) => s.id === id))];
  const remaining = profile.targets.kcal - log.totals.kcal;
  const budgetState = calorieBudgetState(log.totals.kcal, profile.targets.kcal);
  const menuEntries = sectionMenu ? log.meals.filter((m) => m.slot === sectionMenu) : [];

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
          <p className={`text-lg font-bold tabular-nums ${budgetState === 'over' ? 'text-danger' : budgetState === 'near' ? 'text-fat' : 'text-accent'}`}>
            {Math.abs(remaining)}
          </p>
          <p className="text-xs text-muted">{remaining < 0 ? 'kcal over' : 'kcal left'}</p>
        </div>
      </Card>

      {sectionIds.map((slot) => {
        const entries = log.meals.filter((m) => m.slot === slot);
        const t = sumMacros(entries);
        return (
          <Card key={slot} className="overflow-hidden p-0">
            <div className="flex items-center justify-between gap-1 py-1 pr-1 pl-4">
              <div className="min-w-0 flex-1">
                <h2 className="truncate font-bold">{label(slot)}</h2>
                <p className="text-xs text-muted tabular-nums">{entries.length ? `${t.kcal} kcal · P ${t.proteinG} C ${t.carbsG} F ${t.fatG}` : 'Nothing logged'}</p>
              </div>
              {entries.length > 0 && (
                <IconButton label={`More options for ${label(slot)}`} onClick={() => setSectionMenu(slot)}>
                  <MoreHorizontal className="size-5" />
                </IconButton>
              )}
              <IconButton
                label={`Add to ${label(slot)}`}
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
                    <SwipeRow onDelete={() => deleteEntry(e)} label={e.name}>
                      <button
                        type="button"
                        onClick={() => setEditing(e)}
                        className="flex min-h-14 w-full items-center justify-between gap-3 px-4 py-2 text-left hover:bg-surface-2/50"
                      >
                        <span className="min-w-0">
                          <span className="block truncate">{e.name}</span>
                          <span className="block truncate text-xs text-muted">
                            {[
                              e.grams !== undefined ? `${e.grams} g` : e.servings !== undefined ? `${e.servings} ${e.servings === 1 ? 'portion' : 'portions'}` : e.source === 'quick' ? 'Quick add' : null,
                              e.brand,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </span>
                        </span>
                        <span className="shrink-0 text-right">
                          <span className="block font-semibold tabular-nums">{e.kcal}</span>
                          <MacroLine m={e} className="gap-1.5 text-[10px] text-muted" />
                        </span>
                      </button>
                    </SwipeRow>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        );
      })}

      <button type="button" onClick={() => setSlotsOpen(true)} className="flex min-h-11 items-center justify-center gap-2 text-sm font-medium text-muted">
        <SlidersHorizontal className="size-4" aria-hidden="true" /> Customise meal and snack sections
      </button>

      <AddFoodSheet
        open={addSlot !== null}
        slot={addSlot ?? lastSlot}
        foods={foods}
        initialTab={addTab}
        onClose={() => {
          setAddSlot(null);
          setAddTab(undefined);
        }}
        onAddFood={(food, grams, slot) => {
          addEntries([entryFromFood(food, grams, slot)]);
          recordFoodUse(store, food);
          say(`Added ${food.name}`);
        }}
        onAddEntry={(entry) => {
          addEntries([entry]);
          say(`Added ${entry.kcal} kcal`);
        }}
        onAddEntries={(entries, name) => {
          addEntries(entries);
          say(`Added ${name}`);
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
          const entry = log.meals.find((m) => m.id === id);
          setEditing(null);
          if (entry) deleteEntry(entry);
        }}
        onCopy={(entry) => {
          setEditing(null);
          setCopying({ entries: [entry], title: `Copy ${entry.name}` });
        }}
      />

      {sectionMenu && (
        <BottomSheet open onClose={() => setSectionMenu(null)} title={label(sectionMenu)}>
          <div className="flex flex-col gap-2 pb-3">
            <Button
              variant="secondary"
              block
              onClick={() => {
                setCopying({ entries: menuEntries, title: `Copy ${label(sectionMenu)}` });
                setSectionMenu(null);
              }}
            >
              <CalendarPlus className="size-4" aria-hidden="true" /> Copy to another day
            </Button>
            <Button
              variant="secondary"
              block
              onClick={() => {
                setSaving(sectionMenu);
                setSectionMenu(null);
              }}
            >
              <BookmarkPlus className="size-4" aria-hidden="true" /> Save as a meal
            </Button>
          </div>
        </BottomSheet>
      )}
      {copying && <CopyToSheet entries={copying.entries} title={copying.title} today={today} onDone={say} onClose={() => setCopying(null)} />}
      {saving && (
        <SaveMealSheet
          entries={log.meals.filter((m) => m.slot === saving)}
          suggestedName={`My ${label(saving).toLowerCase()}`}
          onDone={say}
          onClose={() => setSaving(null)}
        />
      )}
      {slotsOpen && <MealSlotsSheet onClose={() => setSlotsOpen(false)} />}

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
          className="animate-fade fixed inset-x-4 z-50 mx-auto flex max-w-md items-center gap-3 rounded-xl bg-text px-4 py-3 text-sm font-medium text-bg shadow-lg"
          style={{ bottom: 'calc(5rem + env(safe-area-inset-bottom))' }}
        >
          <span className="flex-1 text-center">{toast.text}</span>
          {toast.undo && (
            <button
              type="button"
              className="min-h-9 rounded-lg px-3 font-bold text-accent-ink underline"
              onClick={() => {
                toast.undo?.();
                setToast(null);
              }}
            >
              Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** The section that fits the time of day (breakfast before 10:30, lunch until 14:30, etc.). */
function slotForNow(ids: readonly string[], now = new Date()): string {
  const h = now.getHours() + now.getMinutes() / 60;
  const core = h < 10.5 ? 'breakfast' : h < 14.5 ? 'lunch' : h >= 17 && h < 21 ? 'dinner' : null;
  if (core) return core;
  const idx = ids.indexOf(h < 17 ? 'lunch' : 'dinner');
  const after = ids.slice(idx + 1).find((id) => !['breakfast', 'lunch', 'dinner'].includes(id));
  return after ?? ids.find((id) => !['breakfast', 'lunch', 'dinner'].includes(id)) ?? 'snacks';
}
