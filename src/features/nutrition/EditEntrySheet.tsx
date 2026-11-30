import { CalendarPlus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { BottomSheet } from '../../components/BottomSheet';
import { NumInput } from '../../components/NumInput';
import { Button } from '../../components/ui';
import { scaleMacros } from '../../engines/macros';
import { SlotChips } from '../../components/SlotChips';
import type { MealEntry } from '../../types';
import { MacroLine } from './MacroLine';

export function EditEntrySheet({
  entry,
  onClose,
  onSave,
  onDelete,
  onCopy,
}: {
  entry: MealEntry | null;
  onClose: () => void;
  onSave: (entry: MealEntry) => void;
  onDelete: (id: string) => void;
  onCopy?: (entry: MealEntry) => void;
}) {
  return (
    <BottomSheet open={entry !== null} onClose={onClose} title="Edit entry">
      {entry && <EditEntryBody key={entry.id} entry={entry} onSave={onSave} onDelete={onDelete} onCopy={onCopy} />}
    </BottomSheet>
  );
}

function EditEntryBody({
  entry,
  onSave,
  onDelete,
  onCopy,
}: {
  entry: MealEntry;
  onSave: (entry: MealEntry) => void;
  onDelete: (id: string) => void;
  onCopy?: (entry: MealEntry) => void;
}) {
  const [grams, setGrams] = useState<number | undefined>(entry.grams);
  const [servings, setServings] = useState<number | undefined>(entry.servings);
  const [slot, setSlot] = useState(entry.slot);
  const canScale = entry.grams !== undefined && entry.grams > 0;
  const canScaleServings = !canScale && entry.servings !== undefined && entry.servings > 0;
  const isQuickAdd = !canScale && !canScaleServings;

  const [kcal, setKcal] = useState<number | undefined>(entry.kcal);
  const [proteinG, setProteinG] = useState<number | undefined>(entry.proteinG);
  const [carbsG, setCarbsG] = useState<number | undefined>(entry.carbsG);
  const [fatG, setFatG] = useState<number | undefined>(entry.fatG);
  const [fibreG, setFibreG] = useState<number | undefined>(entry.fibreG);

  const factor =
    canScale ? (grams && grams > 0 ? grams / (entry.grams as number) : 0) : canScaleServings ? (servings && servings > 0 ? servings / (entry.servings as number) : 0) : 1;
  // Scale the snapshot proportionally so edits don't depend on the food still existing.
  const macros = isQuickAdd
    ? {
        kcal: Math.round(kcal ?? 0),
        proteinG: Math.round((proteinG ?? 0) * 10) / 10,
        carbsG: Math.round((carbsG ?? 0) * 10) / 10,
        fatG: Math.round((fatG ?? 0) * 10) / 10,
        fibreG: Math.round((fibreG ?? 0) * 10) / 10,
      }
    : scaleMacros(entry, factor);

  const invalid = (canScale && !(grams && grams > 0)) || (canScaleServings && !(servings && servings > 0)) || (isQuickAdd && kcal === undefined);
  const draft: MealEntry = {
    ...entry,
    ...macros,
    slot,
    ...(canScale && grams && grams > 0 ? { grams: Math.round(grams * 10) / 10 } : {}),
    ...(canScaleServings && servings && servings > 0 ? { servings: Math.round(servings * 100) / 100 } : {}),
  };

  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="text-lg font-bold">{entry.name}</p>
        {entry.brand && <p className="text-sm text-muted">{entry.brand}</p>}
      </div>
      {canScale && <NumInput label="Amount" unit="g" value={grams} onValue={setGrams} />}
      {canScaleServings && <NumInput label="Portions" value={servings} onValue={setServings} />}
      {isQuickAdd && (
        <div className="grid grid-cols-2 gap-3">
          <NumInput label="Calories" unit="kcal" value={kcal} onValue={setKcal} />
          <NumInput label="Protein" unit="g" value={proteinG} onValue={setProteinG} />
          <NumInput label="Carbs" unit="g" value={carbsG} onValue={setCarbsG} />
          <NumInput label="Fat" unit="g" value={fatG} onValue={setFatG} />
          <NumInput label="Fibre" unit="g" value={fibreG} onValue={setFibreG} />
        </div>
      )}
      <div className="rounded-2xl bg-surface-2/60 p-4">
        <p className="text-3xl font-extrabold tabular-nums">
          {macros.kcal} <span className="text-base font-medium text-muted">kcal</span>
        </p>
        <MacroLine m={macros} className="mt-1" />
      </div>
      <SlotChips value={slot} onChange={setSlot} />
      {onCopy && (
        <Button variant="secondary" disabled={invalid} onClick={() => onCopy(draft)}>
          <CalendarPlus className="size-4" aria-hidden="true" /> Copy to another day
        </Button>
      )}
      <div className="flex gap-2">
        <Button variant="danger" onClick={() => onDelete(entry.id)}>
          <Trash2 className="size-4" aria-hidden="true" /> Delete
        </Button>
        <Button className="flex-1" disabled={invalid} onClick={() => onSave(draft)}>
          Save
        </Button>
      </div>
    </div>
  );
}
