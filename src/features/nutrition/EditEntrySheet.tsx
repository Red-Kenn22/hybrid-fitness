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
  const factor = canScale && grams ? grams / (entry.grams as number) : canScaleServings && servings ? servings / (entry.servings as number) : 1;
  // Scale the snapshot proportionally so edits don't depend on the food still existing.
  const scaled = scaleMacros(entry, factor);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="text-lg font-bold">{entry.name}</p>
        {entry.brand && <p className="text-sm text-muted">{entry.brand}</p>}
      </div>
      {canScale && <NumInput label="Amount" unit="g" value={grams} onValue={setGrams} />}
      {canScaleServings && <NumInput label="Portions" value={servings} onValue={setServings} />}
      <div className="rounded-2xl bg-surface-2/60 p-4">
        <p className="text-3xl font-extrabold tabular-nums">
          {scaled.kcal} <span className="text-base font-medium text-muted">kcal</span>
        </p>
        <MacroLine m={scaled} className="mt-1" />
      </div>
      <SlotChips value={slot} onChange={setSlot} />
      {onCopy && (
        <Button variant="secondary" onClick={() => onCopy(entry)}>
          <CalendarPlus className="size-4" aria-hidden="true" /> Copy to another day
        </Button>
      )}
      <div className="flex gap-2">
        <Button variant="danger" onClick={() => onDelete(entry.id)}>
          <Trash2 className="size-4" aria-hidden="true" /> Delete
        </Button>
        <Button
          className="flex-1"
          disabled={(canScale && !grams) || (canScaleServings && !servings)}
          onClick={() =>
            onSave({
              ...entry,
              ...scaled,
              slot,
              ...(canScale && grams ? { grams: Math.round(grams * 10) / 10 } : {}),
              ...(canScaleServings && servings ? { servings: Math.round(servings * 100) / 100 } : {}),
            })
          }
        >
          Save
        </Button>
      </div>
    </div>
  );
}
