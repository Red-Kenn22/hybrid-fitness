import { Camera, Check, Plus, Sparkles, Unlink, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../../../app/StoreProvider';
import { Button, Chip, cx, parseNum, TextField } from '../../../components/ui';
import { matchFood, type EstimatedItem } from '../../../engines/aiParse';
import { macrosForGrams, sumMacros } from '../../../engines/macros';
import { useGemini } from '../../../hooks/useGemini';
import { newId } from '../../../lib/ids';
import type { FoodItem, MealEntry, MealSlot, NutrientsPer100g } from '../../../types';
import { entryFromFood, recordFoodUse } from '../foodActions';
import { MacroLine } from '../MacroLine';
import { estimatePlate } from './aiActions';

interface Row {
  key: string;
  name: string;
  grams: number;
  per100g: NutrientsPer100g;
  aiName: string;
  aiPer100g: NutrientsPer100g;
  food?: FoodItem;
  confidence: EstimatedItem['confidence'];
}

// Pure oil is ~884 kcal / 100 g fat per 100 g (824 kcal / 91.6 g is per 100 ml).
const OIL: NutrientsPer100g = { kcal: 884, proteinG: 0, carbsG: 0, fatG: 100, fibreG: 0 };
const EXTRAS = [
  { label: '+1 tsp oil', name: 'Cooking oil', grams: 5, per100g: OIL },
  { label: '+1 tbsp oil', name: 'Cooking oil', grams: 14, per100g: OIL },
  { label: '+ knob of butter', name: 'Butter', grams: 10, per100g: { kcal: 744, proteinG: 0.6, carbsG: 0.6, fatG: 82, fibreG: 0 } },
];

/** Add-food tab: photograph a plate, check the AI's itemised estimate, add it all. */
export function PlateTab({ slot, foods, onAdd }: { slot: MealSlot; foods: FoodItem[]; onAdd: (entries: MealEntry[], label: string) => void }) {
  const store = useStore();
  const cfg = useGemini();
  const input = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  if (!cfg) {
    return (
      <div className="flex flex-col items-center gap-3 px-2 py-6 text-center">
        <Sparkles className="size-8 text-accent" aria-hidden="true" />
        <p className="font-semibold">Estimate a meal from a photo</p>
        <p className="text-sm text-muted">Add your free Google Gemini key in Settings → AI helpers to use this.</p>
        <Link to="/settings" className="min-h-11 rounded-xl bg-surface-2 px-4 py-2.5 text-sm font-semibold">
          Open Settings
        </Link>
      </div>
    );
  }

  const analyse = async () => {
    if (!photo) return;
    setBusy(true);
    setError(null);
    try {
      const items = await estimatePlate(photo, note);
      setRows(
        items.map((i) => {
          const food = matchFood(i.name, foods, { asServed: true });
          return {
            key: newId(),
            name: food?.name ?? i.name,
            grams: i.grams,
            per100g: food?.per100g ?? i.per100g,
            aiName: i.name,
            aiPer100g: i.per100g,
            food,
            confidence: i.confidence,
          };
        }),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t analyse that photo.');
    } finally {
      setBusy(false);
    }
  };

  const validRows = rows ? rows.filter((r) => r.grams > 0) : [];
  const total = rows ? sumMacros(rows.map((r) => macrosForGrams(r.per100g, r.grams))) : null;

  const unlink = (key: string) =>
    setRows((cur) => cur?.map((x) => (x.key === key ? { ...x, name: x.aiName, per100g: x.aiPer100g, food: undefined } : x)) ?? null);

  const addAll = () => {
    if (!validRows.length) return;
    const entries = validRows.map((r): MealEntry => {
      if (r.food) {
        recordFoodUse(store, r.food);
        return entryFromFood(r.food, r.grams, slot);
      }
      return { id: newId(), slot, source: 'quick', name: r.name, grams: r.grams, brand: 'Photo estimate', loggedAt: Date.now(), ...macrosForGrams(r.per100g, r.grams) };
    });
    onAdd(entries, `${entries.length} item${entries.length === 1 ? '' : 's'} from your photo`);
  };

  return (
    <div className="flex flex-col gap-3">
      <input
        ref={input}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          setPhoto(f);
          setPreview(URL.createObjectURL(f));
          setRows(null);
          setError(null);
        }}
      />
      {preview ? (
        <button type="button" onClick={() => input.current?.click()} className="relative overflow-hidden rounded-2xl" aria-label="Retake photo">
          <img src={preview} alt="Your meal" className="max-h-56 w-full object-cover" />
          <span className="absolute right-2 bottom-2 rounded-full bg-black/60 px-3 py-1 text-xs font-semibold text-white">Retake</span>
        </button>
      ) : (
        <Button block onClick={() => input.current?.click()}>
          <Camera className="size-5" aria-hidden="true" /> Photograph your meal
        </Button>
      )}

      {photo && !rows && (
        <>
          <TextField label="Anything the photo can’t show? (optional)" value={note} onChange={setNote} placeholder="e.g. cooked in 1 tbsp olive oil, large plate" />
          <p className="text-xs text-muted">Photos are sent directly to Google’s Gemini API using your own key and aren’t stored by Hybrid.</p>
          <Button block disabled={busy} onClick={() => void analyse()}>
            <Sparkles className="size-4" aria-hidden="true" /> {busy ? 'Estimating…' : 'Estimate nutrition'}
          </Button>
        </>
      )}
      {error && <p className="text-sm text-danger" role="alert">{error}</p>}

      {rows && total && (
        <>
          <div className="rounded-2xl bg-surface-2/60 p-3">
            <p className="text-2xl font-extrabold tabular-nums">{total.kcal} kcal</p>
            <MacroLine m={total} />
            <p className="mt-1 text-xs text-muted">Rough photo estimate (typically ±20–30%). Adjust grams to match what you ate.</p>
          </div>
          <ul className="flex flex-col divide-y divide-border/60 overflow-hidden rounded-2xl border border-border/60">
            {rows.map((r) => (
              <li key={r.key} className="flex items-center gap-2 py-1.5 pr-1 pl-3">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{r.name}</span>
                  <span className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className={cx(r.food ? 'text-accent' : r.confidence === 'low' ? 'text-fat' : 'text-muted')}>
                      {r.food ? 'Matched to your food' : `AI estimate${r.confidence === 'low' ? ' · low confidence' : ''}`} · {macrosForGrams(r.per100g, r.grams).kcal} kcal
                    </span>
                    {r.food && (
                      <button
                        type="button"
                        onClick={() => unlink(r.key)}
                        className="inline-flex items-center gap-0.5 rounded bg-surface-2 px-1.5 py-0.5 text-[10px] font-medium text-muted hover:text-text"
                      >
                        <Unlink className="size-2.5" aria-hidden="true" /> Use AI
                      </button>
                    )}
                  </span>
                </span>
                <label className="flex min-h-11 items-center rounded-xl border border-border bg-surface-2/60 px-2 focus-within:border-accent">
                  <span className="sr-only">{r.name} grams</span>
                  <input
                    inputMode="decimal"
                    defaultValue={String(r.grams)}
                    onFocus={(e) => e.currentTarget.select()}
                    onChange={(e) => {
                      const g = parseNum(e.target.value);
                      setRows((cur) => cur?.map((x) => (x.key === r.key ? { ...x, grams: g && g > 0 ? g : 0 } : x)) ?? null);
                    }}
                    className="w-14 bg-transparent text-right tabular-nums outline-none"
                  />
                  <span className="pl-1 text-xs text-muted">g</span>
                </label>
                <button
                  type="button"
                  aria-label={`Remove ${r.name}`}
                  onClick={() => setRows((cur) => cur?.filter((x) => x.key !== r.key) ?? null)}
                  className="inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-surface-2"
                >
                  <X className="size-4" />
                </button>
              </li>
            ))}
          </ul>
          {!rows.some((r) => /\b(oil|butter|ghee|margarine)\b/i.test(r.name)) && (
            <>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Add cooking fat">
                {EXTRAS.map((x) => (
                  <Chip
                    key={x.label}
                    className="min-h-9 px-3 text-xs"
                    onClick={() =>
                      setRows((cur) => [
                        ...(cur ?? []),
                        { key: newId(), name: x.name, grams: x.grams, per100g: x.per100g, aiName: x.name, aiPer100g: x.per100g, confidence: 'high' },
                      ])
                    }
                  >
                    <Plus className="size-3.5" aria-hidden="true" /> {x.label.replace(/^\+\s?/, '')}
                  </Chip>
                ))}
              </div>
              <p className="text-xs text-muted">Hidden oil and butter are the most common thing photos miss.</p>
            </>
          )}
          <Button block onClick={addAll} disabled={!validRows.length}>
            <Check className="size-4" aria-hidden="true" /> Add {validRows.length} item{validRows.length === 1 ? '' : 's'}
          </Button>
        </>
      )}
    </div>
  );
}
