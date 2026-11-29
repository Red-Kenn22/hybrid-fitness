import { Pencil } from 'lucide-react';
import { useState } from 'react';
import { NumInput } from '../../components/NumInput';
import { Button, Chip, Segmented } from '../../components/ui';
import { macrosForGrams } from '../../engines/macros';
import { MEAL_SLOT_LABELS, MEAL_SLOTS, type FoodItem, type MealSlot } from '../../types';
import { MacroLine } from './MacroLine';

/** Gram / serving adjuster with live macros. */
export function FoodPortion({
  food,
  slot: initialSlot,
  onAdd,
  onEdit,
  hideSlot,
  addLabel,
}: {
  food: FoodItem;
  slot: MealSlot;
  onAdd: (grams: number, slot: MealSlot) => void;
  onEdit?: () => void;
  /** Ingredient picking: no meal slot, custom button text. */
  hideSlot?: boolean;
  addLabel?: string;
}) {
  const hasServing = Boolean(food.servingSizeG);
  const [unit, setUnit] = useState<'g' | 'serving'>(hasServing ? 'serving' : 'g');
  const [amount, setAmount] = useState<number | undefined>(hasServing ? 1 : 100);
  const [slot, setSlot] = useState<MealSlot>(initialSlot);

  const grams = amount === undefined ? 0 : unit === 'g' ? amount : amount * (food.servingSizeG ?? 0);
  const macros = macrosForGrams(food.per100g, grams);
  const presets = unit === 'g' ? [50, 100, 150, 200] : [0.5, 1, 1.5, 2];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-lg leading-tight font-bold">{food.name}</p>
          <p className="text-sm text-muted">
            {[food.brand, food.source === 'off' ? 'Open Food Facts' : 'Custom food'].filter(Boolean).join(' · ')}
          </p>
          <p className="mt-1 text-xs text-muted">
            Per 100 g: {food.per100g.kcal} kcal · P {food.per100g.proteinG} · C {food.per100g.carbsG} · F {food.per100g.fatG}
          </p>
        </div>
        {onEdit && (
          <Button variant="ghost" className="min-h-9 shrink-0 px-2.5 text-xs text-muted" onClick={onEdit}>
            <Pencil className="size-3.5" aria-hidden="true" /> Edit
          </Button>
        )}
      </div>

      {hasServing && (
        <Segmented
          value={unit}
          onChange={(u) => {
            setUnit(u);
            setAmount(u === 'g' ? Math.round(grams) || 100 : 1);
          }}
          options={[
            { value: 'serving', label: `Servings (${food.servingSizeG} g)` },
            { value: 'g', label: 'Grams' },
          ]}
        />
      )}

      <NumInput label={unit === 'g' ? 'Amount' : 'Servings'} unit={unit === 'g' ? 'g' : '×'} value={amount} onValue={setAmount} />
      <div className="flex gap-2">
        {presets.map((p) => (
          <Chip key={p} selected={amount === p} className="flex-1 px-2" onClick={() => setAmount(p)}>
            {p}
            {unit === 'g' ? ' g' : '×'}
          </Chip>
        ))}
      </div>

      <div className="rounded-2xl bg-surface-2/60 p-4">
        <p className="text-3xl font-extrabold tabular-nums">
          {macros.kcal} <span className="text-base font-medium text-muted">kcal</span>
        </p>
        <MacroLine m={macros} className="mt-1" />
        {unit === 'serving' && <p className="mt-1 text-xs text-muted">{Math.round(grams)} g total</p>}
      </div>

      {!hideSlot && (
        <div className="flex flex-wrap gap-2">
          {MEAL_SLOTS.map((s) => (
            <Chip key={s} selected={slot === s} onClick={() => setSlot(s)}>
              {MEAL_SLOT_LABELS[s]}
            </Chip>
          ))}
        </div>
      )}

      <Button block disabled={grams <= 0} onClick={() => onAdd(grams, slot)}>
        {addLabel ?? `Add to ${MEAL_SLOT_LABELS[slot]}`}
      </Button>
    </div>
  );
}
