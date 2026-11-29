import { useState, type FormEvent } from 'react';
import { NumInput } from '../../components/NumInput';
import { Button, TextField } from '../../components/ui';
import { foodIdForBarcode, isValidBarcode } from '../../engines/openFoodFacts';
import { newId } from '../../lib/ids';
import type { FoodItem } from '../../types';

/** Manual food creation & cached-food editing — always per 100 g so it never mixes denominators. */
export function CustomFoodForm({
  initialBarcode,
  initialName,
  initial,
  editing,
  onCreate,
  onCancel,
}: {
  initialBarcode?: string;
  initialName?: string;
  /** Prefill (e.g. from an AI label read). */
  initial?: Partial<Pick<FoodItem, 'name' | 'brand' | 'per100g' | 'servingSizeG'>>;
  editing?: FoodItem;
  onCreate: (food: FoodItem) => void;
  onCancel?: () => void;
}) {
  const [name, setName] = useState(editing?.name ?? initial?.name ?? initialName ?? '');
  const [brand, setBrand] = useState(editing?.brand ?? initial?.brand ?? '');
  const [barcode, setBarcode] = useState(editing?.barcode ?? initialBarcode ?? '');
  const [kcal, setKcal] = useState<number | undefined>(editing?.per100g.kcal ?? initial?.per100g?.kcal);
  const [protein, setProtein] = useState<number | undefined>(editing?.per100g.proteinG ?? initial?.per100g?.proteinG);
  const [carbs, setCarbs] = useState<number | undefined>(editing?.per100g.carbsG ?? initial?.per100g?.carbsG);
  const [fat, setFat] = useState<number | undefined>(editing?.per100g.fatG ?? initial?.per100g?.fatG);
  const [fibre, setFibre] = useState<number | undefined>(editing?.per100g.fibreG ?? initial?.per100g?.fibreG);
  const [serving, setServing] = useState<number | undefined>(editing?.servingSizeG ?? initial?.servingSizeG);
  const [error, setError] = useState<string | null>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const code = barcode.trim();
    if (!name.trim()) return setError('Give the food a name.');
    if (kcal === undefined || kcal < 0) return setError('Enter calories per 100 g (0 or more).');
    if ((protein ?? 0) < 0 || (carbs ?? 0) < 0 || (fat ?? 0) < 0 || (fibre ?? 0) < 0) {
      return setError('Macros can’t be negative.');
    }
    if (code && !isValidBarcode(code)) return setError('Barcodes are 8–14 digits.');
    const now = Date.now();
    const food: FoodItem = {
      id: editing ? editing.id : code ? foodIdForBarcode(code) : `custom_${newId()}`,
      name: name.trim(),
      source: editing ? editing.source : 'custom',
      per100g: {
        ...(editing?.per100g ?? {}),
        kcal: Math.round(kcal),
        proteinG: protein ?? 0,
        carbsG: carbs ?? 0,
        fatG: fat ?? 0,
        fibreG: fibre ?? 0,
      },
      useCount: editing?.useCount ?? 0,
      lastUsedAt: editing?.lastUsedAt ?? now,
      createdAt: editing?.createdAt ?? now,
    };
    if (brand.trim()) food.brand = brand.trim();
    if (code) food.barcode = code;
    if (serving && serving > 0) {
      food.servingSizeG = serving;
      food.servingLabel = editing && editing.servingSizeG === serving && editing.servingLabel ? editing.servingLabel : `${serving} g`;
    }
    onCreate(food);
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <TextField label="Name" value={name} onChange={setName} placeholder="e.g. Homemade granola" maxLength={80} />
      <div className="grid grid-cols-2 gap-3">
        <TextField label="Brand (optional)" value={brand} onChange={setBrand} maxLength={40} />
        <TextField
          label="Barcode (optional)"
          value={barcode}
          onChange={setBarcode}
          inputMode="numeric"
          maxLength={14}
          disabled={Boolean(editing?.barcode)}
        />
      </div>
      <p className="mt-1 text-sm font-semibold">Nutrition per 100 g</p>
      <div className="grid grid-cols-2 gap-3">
        <NumInput label="Calories" unit="kcal" value={kcal} onValue={setKcal} />
        <NumInput label="Protein" unit="g" value={protein} onValue={setProtein} />
        <NumInput label="Carbs" unit="g" value={carbs} onValue={setCarbs} />
        <NumInput label="Fat" unit="g" value={fat} onValue={setFat} />
        <NumInput label="Fibre" unit="g" value={fibre} onValue={setFibre} />
        <NumInput label="Serving size" unit="g" value={serving} onValue={setServing} hint="Optional" />
      </div>
      <p className="text-xs text-muted">Pack only lists kJ? Divide by 4.184 for kcal.</p>
      {error && (
        <p role="alert" className="rounded-xl bg-danger/15 p-3 text-sm text-danger">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        {onCancel && (
          <Button variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" className="flex-1">
          {editing ? 'Save changes' : 'Save food'}
        </Button>
      </div>
    </form>
  );
}
