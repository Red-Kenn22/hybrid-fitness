import { useState, type FormEvent } from 'react';
import { NumInput } from '../../components/NumInput';
import { Button, TextField } from '../../components/ui';
import { foodIdForBarcode, isValidBarcode } from '../../engines/openFoodFacts';
import { newId } from '../../lib/ids';
import type { FoodItem } from '../../types';

/** Manual food creation — always per 100 g so it never mixes denominators. */
export function CustomFoodForm({
  initialBarcode,
  initialName,
  onCreate,
}: {
  initialBarcode?: string;
  initialName?: string;
  onCreate: (food: FoodItem) => void;
}) {
  const [name, setName] = useState(initialName ?? '');
  const [brand, setBrand] = useState('');
  const [barcode, setBarcode] = useState(initialBarcode ?? '');
  const [kcal, setKcal] = useState<number | undefined>();
  const [protein, setProtein] = useState<number | undefined>();
  const [carbs, setCarbs] = useState<number | undefined>();
  const [fat, setFat] = useState<number | undefined>();
  const [fibre, setFibre] = useState<number | undefined>();
  const [serving, setServing] = useState<number | undefined>();
  const [error, setError] = useState<string | null>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const code = barcode.trim();
    if (!name.trim()) return setError('Give the food a name.');
    if (kcal === undefined) return setError('Enter calories per 100 g.');
    if (code && !isValidBarcode(code)) return setError('Barcodes are 8–14 digits.');
    const now = Date.now();
    const food: FoodItem = {
      id: code ? foodIdForBarcode(code) : `custom_${newId()}`,
      name: name.trim(),
      source: 'custom',
      per100g: { kcal: Math.round(kcal), proteinG: protein ?? 0, carbsG: carbs ?? 0, fatG: fat ?? 0, fibreG: fibre ?? 0 },
      useCount: 0,
      lastUsedAt: now,
      createdAt: now,
    };
    if (brand.trim()) food.brand = brand.trim();
    if (code) food.barcode = code;
    if (serving && serving > 0) {
      food.servingSizeG = serving;
      food.servingLabel = `${serving} g`;
    }
    onCreate(food);
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <TextField label="Name" value={name} onChange={setName} placeholder="e.g. Homemade granola" maxLength={80} />
      <div className="grid grid-cols-2 gap-3">
        <TextField label="Brand (optional)" value={brand} onChange={setBrand} maxLength={40} />
        <TextField label="Barcode (optional)" value={barcode} onChange={setBarcode} inputMode="numeric" maxLength={14} />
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
      <Button type="submit" block>
        Save food
      </Button>
    </form>
  );
}
