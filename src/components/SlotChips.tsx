import { useMealSlots } from '../lib/mealSlots';
import type { MealSlot } from '../types';
import { Chip, cx } from './ui';

/** Meal-section picker using the user's own sections (e.g. Morning snack between meals). */
export function SlotChips({ value, onChange, className }: { value: MealSlot; onChange: (slot: MealSlot) => void; className?: string }) {
  const { slots } = useMealSlots();
  return (
    <div className={cx('flex flex-wrap gap-2', className)} role="group" aria-label="Meal">
      {slots.map((s) => (
        <Chip key={s.id} selected={value === s.id} onClick={() => onChange(s.id)}>
          {s.label}
        </Chip>
      ))}
    </div>
  );
}
