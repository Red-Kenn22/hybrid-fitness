import { useState, type FormEvent } from 'react';
import { NumInput } from '../../components/NumInput';
import { Button, Chip, TextField } from '../../components/ui';
import { kcalFromMacros } from '../../engines/macros';
import { newId } from '../../lib/ids';
import { MEAL_SLOT_LABELS, MEAL_SLOTS, type MealEntry, type MealSlot } from '../../types';

const r1 = (n: number | undefined) => Math.round((n ?? 0) * 10) / 10;

/** Log raw macros without creating a food (e.g. restaurant estimates). */
export function QuickAddForm({ slot: initialSlot, onAdd }: { slot: MealSlot; onAdd: (entry: MealEntry) => void }) {
  const [name, setName] = useState('');
  const [kcal, setKcal] = useState<number | undefined>();
  const [protein, setProtein] = useState<number | undefined>();
  const [carbs, setCarbs] = useState<number | undefined>();
  const [fat, setFat] = useState<number | undefined>();
  const [fibre, setFibre] = useState<number | undefined>();
  const [slot, setSlot] = useState(initialSlot);

  const derived = kcalFromMacros({ proteinG: protein ?? 0, carbsG: carbs ?? 0, fatG: fat ?? 0 });
  const finalKcal = kcal ?? derived;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (finalKcal <= 0) return;
    onAdd({
      id: newId(),
      slot,
      source: 'quick',
      name: name.trim() || 'Quick add',
      kcal: Math.round(finalKcal),
      proteinG: r1(protein),
      carbsG: r1(carbs),
      fatG: r1(fat),
      fibreG: r1(fibre),
      loggedAt: Date.now(),
    });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <TextField label="Label (optional)" value={name} onChange={setName} placeholder="e.g. Pub lunch" maxLength={60} />
      <NumInput
        label="Calories"
        unit="kcal"
        decimal={false}
        value={kcal}
        onValue={setKcal}
        placeholder={derived > 0 ? String(derived) : ''}
        hint={kcal === undefined && derived > 0 ? `Calculated from macros: ${derived} kcal` : undefined}
      />
      <div className="grid grid-cols-2 gap-2">
        <NumInput label="Protein" unit="g" value={protein} onValue={setProtein} />
        <NumInput label="Carbs" unit="g" value={carbs} onValue={setCarbs} />
        <NumInput label="Fat" unit="g" value={fat} onValue={setFat} />
        <NumInput label="Fibre" unit="g" value={fibre} onValue={setFibre} hint="Optional" />
      </div>
      <div className="flex flex-wrap gap-2">
        {MEAL_SLOTS.map((s) => (
          <Chip key={s} selected={slot === s} onClick={() => setSlot(s)}>
            {MEAL_SLOT_LABELS[s]}
          </Chip>
        ))}
      </div>
      <Button type="submit" block disabled={finalKcal <= 0}>
        Add {finalKcal > 0 ? `${Math.round(finalKcal)} kcal` : ''} to {MEAL_SLOT_LABELS[slot]}
      </Button>
    </form>
  );
}
