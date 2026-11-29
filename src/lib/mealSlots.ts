import { useMemo } from 'react';
import { useProfile } from '../app/StoreProvider';
import { slotTag } from '../engines/mealPlanner';
import { MEAL_SLOT_LABELS, type MealSlotConfig } from '../types';
import { newId } from './ids';

/** The three main meals always exist; everything else is a snack section. */
export const CORE_MEALS = ['breakfast', 'lunch', 'dinner'] as const;
export type SlotKind = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export const DEFAULT_MEAL_SLOTS: MealSlotConfig[] = [
  { id: 'breakfast', label: 'Breakfast' },
  { id: 'lunch', label: 'Lunch' },
  { id: 'dinner', label: 'Dinner' },
  { id: 'snacks', label: 'Snacks' },
];

export const SLOT_PRESETS: { id: string; label: string; slots: MealSlotConfig[] }[] = [
  { id: 'simple', label: '3 meals + snacks', slots: DEFAULT_MEAL_SLOTS },
  {
    id: 'between',
    label: 'Snack between each meal',
    slots: [
      { id: 'breakfast', label: 'Breakfast' },
      { id: 'snack-am', label: 'Morning snack' },
      { id: 'lunch', label: 'Lunch' },
      { id: 'snack-pm', label: 'Afternoon snack' },
      { id: 'dinner', label: 'Dinner' },
      { id: 'snacks', label: 'Evening snack' },
    ],
  },
];

export function slotKind(id: string): SlotKind {
  return slotTag(id) as SlotKind;
}

export const newSnackId = () => `snack-${newId().replace(/-/g, '').slice(0, 8)}`;

/** The user's sections in order, always including the three main meals. */
export function mealSlots(profile: { mealSlots?: MealSlotConfig[] }): MealSlotConfig[] {
  const raw = profile.mealSlots?.length ? profile.mealSlots : DEFAULT_MEAL_SLOTS;
  const seen = new Set<string>();
  const out: MealSlotConfig[] = [];
  for (const s of raw) {
    if (!s.id || seen.has(s.id)) continue;
    seen.add(s.id);
    out.push({ id: s.id, label: s.label.trim() || MEAL_SLOT_LABELS[s.id] || 'Snack' });
  }
  for (const core of CORE_MEALS) if (!seen.has(core)) out.push({ id: core, label: MEAL_SLOT_LABELS[core] ?? core });
  return out;
}

export function slotLabeller(slots: readonly MealSlotConfig[]) {
  return (id: string) => slots.find((s) => s.id === id)?.label ?? MEAL_SLOT_LABELS[id] ?? 'Snack';
}

export function useMealSlots() {
  const { profile } = useProfile();
  return useMemo(() => {
    const slots = mealSlots(profile);
    return { slots, ids: slots.map((s) => s.id), label: slotLabeller(slots) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.mealSlots]);
}
