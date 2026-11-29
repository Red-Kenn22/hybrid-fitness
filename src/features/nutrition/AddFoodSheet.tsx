import { ArrowLeft, Barcode, Camera, ChefHat, ChevronRight, Globe, History, PenLine, Search, Zap } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useStore } from '../../app/StoreProvider';
import { BottomSheet } from '../../components/BottomSheet';
import { Button, EmptyState, IconButton, Segmented, Spinner, TextField, cx } from '../../components/ui';
import { isValidBarcode, searchProducts, type SearchHit } from '../../engines/openFoodFacts';
import { persist } from '../../firebase/repositories';
import { useOnline } from '../../hooks/data';
import { useMealSlots } from '../../lib/mealSlots';
import type { FoodItem, MealEntry, MealSlot } from '../../types';
import { BarcodeScanner } from './BarcodeScanner';
import { CustomFoodForm } from './CustomFoodForm';
import { FoodPortion } from './FoodPortion';
import { MealsTab } from './MealsTab';
import { AiLabelButton } from './ai/AiLabelButton';
import { PlateTab } from './ai/PlateTab';
import type { LabelResult } from '../../engines/aiParse';
import { frequentFoods, lookupBarcode, searchLocalFoods } from './foodActions';
import { QuickAddForm } from './QuickAddForm';

export type Tab = 'search' | 'frequent' | 'meals' | 'scan' | 'photo' | 'quick' | 'custom';

const TABS: { value: Tab; label: string; icon: typeof Search }[] = [
  { value: 'search', label: 'Search', icon: Search },
  { value: 'frequent', label: 'Frequent', icon: History },
  { value: 'meals', label: 'Meals', icon: ChefHat },
  { value: 'scan', label: 'Scan', icon: Barcode },
  { value: 'photo', label: 'Photo', icon: Camera },
  { value: 'quick', label: 'Quick', icon: Zap },
  { value: 'custom', label: 'Custom', icon: PenLine },
];

const retryText = (ms: number) => `Open Food Facts limit reached — try again in ${Math.ceil(ms / 1000)} s.`;

export function AddFoodSheet({
  open,
  slot,
  foods,
  onClose,
  onAddFood,
  onAddEntry,
  onAddEntries,
  initialTab,
  mode = 'diary',
}: {
  open: boolean;
  slot: MealSlot;
  foods: FoodItem[];
  onClose: () => void;
  onAddFood: (food: FoodItem, grams: number, slot: MealSlot) => void;
  onAddEntry?: (entry: MealEntry) => void;
  /** Saved meals / recipes (diary only). */
  onAddEntries?: (entries: MealEntry[], label: string) => void;
  /** Tab to show when opened (e.g. 'scan' from the home-screen shortcut). */
  initialTab?: Tab;
  /** 'ingredient' (recipe builder): no Quick tab, no meal slot. */
  mode?: 'diary' | 'ingredient';
}) {
  const store = useStore();
  const online = useOnline();
  const { label } = useMealSlots();
  const [tab, setTab] = useState<Tab>('search');
  useEffect(() => {
    if (open && initialTab) setTab(initialTab);
  }, [open, initialTab]);
  const [selected, setSelected] = useState<FoodItem | null>(null);
  const [editingFood, setEditingFood] = useState<FoodItem | null>(null);
  const [query, setQuery] = useState('');
  const [remote, setRemote] = useState<SearchHit[] | null>(null);
  const [remoteBusy, setRemoteBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [scanKey, setScanKey] = useState(0);
  const [manualCode, setManualCode] = useState('');
  const [lookupBusy, setLookupBusy] = useState(false);
  const [customPrefill, setCustomPrefill] = useState<{ barcode?: string; name?: string; label?: LabelResult }>({});
  const [labelVersion, setLabelVersion] = useState(0);

  const close = () => {
    setSelected(null);
    setEditingFood(null);
    setMessage(null);
    onClose();
  };

  const runRemoteSearch = async (e?: FormEvent) => {
    e?.preventDefault();
    if (query.trim().length < 2) return;
    setRemoteBusy(true);
    setMessage(null);
    const r = await searchProducts(query);
    setRemoteBusy(false);
    if (r.status === 'ok') {
      setRemote(r.hits);
      if (r.hits.length === 0) setMessage('No UK matches on Open Food Facts. Try fewer or different words, or create a custom food.');
    } else setMessage(r.status === 'rate_limited' ? retryText(r.retryInMs) : r.message);
  };

  /** Search results carry no nutrition — resolve via the cache-first barcode lookup. */
  const pickHit = (hit: SearchHit) => {
    if (hit.food) setSelected(foods.find((f) => f.id === hit.food?.id) ?? hit.food);
    else void handleBarcode(hit.code);
  };

  const handleBarcode = async (code: string) => {
    setLookupBusy(true);
    setMessage(null);
    const r = await lookupBarcode(store, foods, code);
    setLookupBusy(false);
    switch (r.status) {
      case 'found':
        setSelected(r.food);
        break;
      case 'not_found':
      case 'incomplete':
        setMessage(
          r.status === 'not_found'
            ? `Barcode ${code} isn’t on Open Food Facts yet. Add it as a custom food — it’ll be found next time you scan it.`
            : `Open Food Facts has “${r.name ?? code}” but without nutrition data. Add the per-100 g values from the pack.`,
        );
        setCustomPrefill({ barcode: code, ...(r.status === 'incomplete' && r.name ? { name: r.name } : {}) });
        setTab('custom');
        break;
      case 'rate_limited':
        setMessage(retryText(r.retryInMs));
        setScanKey((k) => k + 1);
        break;
      case 'error':
        setMessage(r.message);
        setScanKey((k) => k + 1);
        break;
    }
  };

  const local = searchLocalFoods(foods, query);
  const frequent = frequentFoods(foods);

  return (
    <BottomSheet
      open={open}
      onClose={close}
      title={
        editingFood ? (
          <span className="flex items-center gap-1">
            <IconButton label="Back to portion" onClick={() => setEditingFood(null)} className="-ml-2">
              <ArrowLeft className="size-5" />
            </IconButton>
            Edit nutrition
          </span>
        ) : selected ? (
          <span className="flex items-center gap-1">
            <IconButton label="Back to list" onClick={() => setSelected(null)} className="-ml-2">
              <ArrowLeft className="size-5" />
            </IconButton>
            Portion
          </span>
        ) : mode === 'ingredient' ? (
          'Add ingredient'
        ) : (
          `Add to ${label(slot)}`
        )
      }
    >
      {editingFood ? (
        <CustomFoodForm
          key={`edit_${editingFood.id}`}
          editing={editingFood}
          onCancel={() => setEditingFood(null)}
          onCreate={(updated) => {
            persist(store.foods.save(updated));
            setSelected(updated);
            setEditingFood(null);
          }}
        />
      ) : selected ? (
        <FoodPortion
          key={`${selected.id}_${selected.per100g.kcal}_${selected.servingSizeG ?? ''}`}
          food={selected}
          slot={slot}
          hideSlot={mode === 'ingredient'}
          addLabel={mode === 'ingredient' ? 'Add to recipe' : undefined}
          onEdit={() => setEditingFood(selected)}
          onAdd={(grams, s) => {
            onAddFood(selected, grams, s);
            close();
          }}
        />
      ) : (
        <div className="flex flex-col gap-4">
          <Segmented
            value={tab}
            onChange={(t) => {
              setTab(t);
              setMessage(null);
            }}
            options={TABS.filter((t) => mode === 'diary' || (t.value !== 'quick' && t.value !== 'meals' && t.value !== 'photo')).map(({ value, label, icon: Icon }) => ({
              value,
              label: (
                <span className="flex flex-col items-center text-[11px]">
                  <Icon className="size-4" aria-hidden="true" />
                  {label}
                </span>
              ),
            }))}
          />

          {message && (
            <p role="status" className="rounded-xl bg-surface-2 p-3 text-sm">
              {message}
            </p>
          )}

          {tab === 'search' && (
            <>
              <form onSubmit={(e) => void runRemoteSearch(e)} className="flex flex-col gap-2">
                <TextField
                  label="Search your foods"
                  type="search"
                  value={query}
                  onChange={(q) => {
                    setQuery(q);
                    setRemote(null);
                  }}
                  placeholder="e.g. oats, chicken"
                  enterKeyHint="search"
                />
              </form>
              <FoodList foods={local} onPick={setSelected} empty={foods.length === 0 ? 'Your food cache is empty — scan or search Open Food Facts.' : 'No saved foods match.'} />
              {/* Remote search is only ever triggered by an explicit tap (OFF allows 10 searches/min). */}
              <Button variant="secondary" block disabled={query.trim().length < 2 || remoteBusy || !online} onClick={() => void runRemoteSearch()}>
                <Globe className="size-4" aria-hidden="true" />
                {online ? `Search Open Food Facts for “${query.trim() || '…'}”` : 'Open Food Facts needs a connection'}
              </Button>
              {(remoteBusy || lookupBusy) && <Spinner label={lookupBusy ? 'Loading nutrition' : 'Searching Open Food Facts'} />}
              {remote && remote.length > 0 && !lookupBusy && (
                <div>
                  <p className="mb-2 text-sm font-semibold text-muted">Open Food Facts (UK) · tap to load nutrition</p>
                  <HitList hits={remote} onPick={pickHit} />
                </div>
              )}
            </>
          )}

          {tab === 'meals' && (
            <>
              <TextField label="Search meals and recipes" type="search" value={query} onChange={setQuery} placeholder="e.g. breakfast, chilli" />
              <MealsTab
                slot={slot}
                query={query}
                onAdd={(entries, label) => {
                  onAddEntries?.(entries, label);
                  close();
                }}
              />
            </>
          )}

          {tab === 'photo' && (
            <PlateTab
              slot={slot}
              foods={foods}
              onAdd={(entries, label) => {
                onAddEntries?.(entries, label);
                close();
              }}
            />
          )}

          {tab === 'frequent' && (
            <FoodList foods={frequent} onPick={setSelected} empty="Foods you log most often will appear here." />
          )}

          {tab === 'scan' && (
            <div className="flex flex-col gap-3">
              {lookupBusy ? (
                <div className="flex aspect-[4/3] items-center justify-center rounded-2xl bg-surface-2">
                  <Spinner label="Looking up barcode" />
                </div>
              ) : (
                <BarcodeScanner key={scanKey} onDetected={(c) => void handleBarcode(c)} />
              )}
              <form
                className="flex items-end gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (isValidBarcode(manualCode)) void handleBarcode(manualCode.trim());
                  else setMessage('Barcodes are 8–14 digits.');
                }}
              >
                <TextField label="Or type the barcode" inputMode="numeric" value={manualCode} onChange={setManualCode} className="flex-1" maxLength={14} />
                <Button type="submit" variant="secondary" className="mb-0.5" disabled={lookupBusy}>
                  Look up
                </Button>
              </form>
              <p className="text-xs text-muted">
                Checks your saved foods first, then Open Food Facts. Product data © Open Food Facts contributors (ODbL).
              </p>
            </div>
          )}

          {tab === 'quick' && (
            <QuickAddForm
              slot={slot}
              onAdd={(entry) => {
                onAddEntry?.(entry);
                close();
              }}
            />
          )}

          {tab === 'custom' && (
            <>
            <AiLabelButton
              onResult={(label) => {
                setCustomPrefill((p) => ({ ...p, label }));
                setLabelVersion((v) => v + 1);
                setMessage('Label read. Check the values against the pack before saving.');
              }}
            />
            <CustomFoodForm
              key={`${customPrefill.barcode ?? 'blank'}-${labelVersion}`}
              initialBarcode={customPrefill.barcode}
              initialName={customPrefill.name}
              initial={customPrefill.label ? { name: customPrefill.label.name || customPrefill.name, brand: customPrefill.label.brand, per100g: customPrefill.label.per100g, servingSizeG: customPrefill.label.servingSizeG } : undefined}
              onCreate={(food) => {
                persist(store.foods.save(food));
                setCustomPrefill({});
                setMessage(null);
                setSelected(food);
              }}
            />
            </>
          )}
        </div>
      )}
    </BottomSheet>
  );
}

function HitList({ hits, onPick }: { hits: SearchHit[]; onPick: (h: SearchHit) => void }) {
  return (
    <ul className="flex flex-col divide-y divide-border/60 overflow-hidden rounded-2xl bg-surface-2/40">
      {hits.map((h) => (
        <li key={h.code}>
          <button
            type="button"
            onClick={() => onPick(h)}
            className="flex min-h-14 w-full items-center justify-between gap-3 px-4 py-2 text-left hover:bg-surface-2"
          >
            <span className="min-w-0">
              <span className="block truncate font-medium">{h.name}</span>
              <span className="block truncate text-xs text-muted">{[h.brand, h.servingLabel].filter(Boolean).join(' · ') || h.code}</span>
            </span>
            {h.food ? (
              <span className="shrink-0 text-right text-sm tabular-nums">
                {h.food.per100g.kcal}
                <span className="block text-[11px] text-muted">kcal/100g</span>
              </span>
            ) : (
              <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden="true" />
            )}
          </button>
        </li>
      ))}
    </ul>
  );
}

function FoodList({ foods, onPick, empty }: { foods: FoodItem[]; onPick: (f: FoodItem) => void; empty?: string }) {
  if (foods.length === 0) return empty ? <EmptyState title={empty} /> : null;
  return (
    <ul className="flex flex-col divide-y divide-border/60 overflow-hidden rounded-2xl bg-surface-2/40">
      {foods.map((f) => (
        <li key={f.id}>
          <button
            type="button"
            onClick={() => onPick(f)}
            className="flex min-h-14 w-full items-center justify-between gap-3 px-4 py-2 text-left hover:bg-surface-2"
          >
            <span className="min-w-0">
              <span className="block truncate font-medium">{f.name}</span>
              <span className="block truncate text-xs text-muted">
                {[f.brand, f.servingLabel, f.useCount > 0 ? `logged ${f.useCount}×` : null].filter(Boolean).join(' · ')}
              </span>
            </span>
            <span className={cx('shrink-0 text-right text-sm tabular-nums')}>
              {f.per100g.kcal}
              <span className="block text-[11px] text-muted">kcal/100g</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
