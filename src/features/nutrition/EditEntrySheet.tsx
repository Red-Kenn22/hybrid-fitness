import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { BottomSheet } from '../../components/BottomSheet';
import { NumInput } from '../../components/NumInput';
import { Button, Chip } from '../../components/ui';
import { scaleMacros } from '../../engines/macros';
import { MEAL_SLOT_LABELS, MEAL_SLOTS, type MealEntry } from '../../types';
import { MacroLine } from './MacroLine';

export function EditEntrySheet({
  entry,
  onClose,
  onSave,
  onDelete,
}: {
  entry: MealEntry | null;
  onClose: () => void;
  onSave: (entry: MealEntry) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <BottomSheet open={entry !== null} onClose={onClose} title="Edit entry">
      {entry && <EditEntryBody key={entry.id} entry={entry} onSave={onSave} onDelete={onDelete} />}
    </BottomSheet>
  );
}

function EditEntryBody({
  entry,
  onSave,
  onDelete,
}: {
  entry: MealEntry;
  onSave: (entry: MealEntry) => void;
  onDelete: (id: string) => void;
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
      <div className="flex flex-wrap gap-2">
        {MEAL_SLOTS.map((s) => (
          <Chip key={s} selected={slot === s} onClick={() => setSlot(s)}>
            {MEAL_SLOT_LABELS[s]}
          </Chip>
        ))}
      </div>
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
