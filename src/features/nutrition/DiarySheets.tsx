import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { useProfile, useStore } from '../../app/StoreProvider';
import { BottomSheet } from '../../components/BottomSheet';
import { Button, Chip, IconButton, TextField } from '../../components/ui';
import { formatFriendly, relativeDayLabel } from '../../engines/dates';
import { sumMacros } from '../../engines/macros';
import { persist } from '../../firebase/repositories';
import { CORE_MEALS, mealSlots, newSnackId, SLOT_PRESETS, useMealSlots } from '../../lib/mealSlots';
import type { MealEntry, MealSlotConfig } from '../../types';
import { appendToDay, copyEntriesTo, savedMealFrom } from './foodActions';
import { MacroLine } from './MacroLine';

/** Copy one entry or a whole section to another day, optionally into a different meal. */
export function CopyToSheet({ entries, title, today, onDone, onClose }: { entries: MealEntry[]; title: string; today: string; onDone: (msg: string) => void; onClose: () => void }) {
  const store = useStore();
  const { slots, label } = useMealSlots();
  const [date, setDate] = useState(today);
  const [slot, setSlot] = useState<string>('');
  const totals = sumMacros(entries);

  return (
    <BottomSheet
      open
      onClose={onClose}
      title={title}
      footer={
        <Button
          block
          disabled={!date}
          onClick={() => {
            void appendToDay(store, date, copyEntriesTo(entries, slot || undefined));
            onDone(`Copied ${entries.length === 1 ? entries[0]!.name : `${entries.length} items`} to ${relativeDayLabel(date, today).toLowerCase()}${slot ? ` · ${label(slot)}` : ''}`);
            onClose();
          }}
        >
          Copy to {date ? formatFriendly(date) : '…'}
        </Button>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-sm text-muted">
          {entries.length === 1 ? entries[0]!.name : `${entries.length} items`} · {totals.kcal} kcal
        </p>
        <TextField label="Date" type="date" value={date} onChange={(d) => d && setDate(d)} />
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-muted">Eaten as (optional)</span>
          <select
            value={slot}
            onChange={(e) => setSlot(e.target.value)}
            className="min-h-12 w-full rounded-xl border border-border bg-surface-2/60 px-3 text-text outline-none focus:border-accent"
          >
            <option value="">{entries.length === 1 ? `Same meal (${label(entries[0]!.slot)})` : 'Same meals as now'}</option>
            {slots.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      </div>
    </BottomSheet>
  );
}

/** Save everything in a section as a named meal you can add again in one tap. */
export function SaveMealSheet({ entries, suggestedName, onDone, onClose }: { entries: MealEntry[]; suggestedName: string; onDone: (msg: string) => void; onClose: () => void }) {
  const store = useStore();
  const [name, setName] = useState(suggestedName);
  const totals = sumMacros(entries);
  return (
    <BottomSheet
      open
      onClose={onClose}
      title="Save as a meal"
      footer={
        <Button
          block
          disabled={!name.trim()}
          onClick={() => {
            persist(store.savedMeals.save(savedMealFrom(name, entries)));
            onDone(`Saved “${name.trim()}”. Find it under Add food → Meals.`);
            onClose();
          }}
        >
          Save meal
        </Button>
      }
    >
      <div className="flex flex-col gap-3">
        <TextField label="Name" value={name} onChange={setName} placeholder="e.g. Usual breakfast" />
        <div className="rounded-2xl bg-surface-2/60 p-3">
          <p className="text-xl font-extrabold tabular-nums">{totals.kcal} kcal</p>
          <MacroLine m={totals} />
        </div>
        <ul className="flex flex-col gap-1 text-sm">
          {entries.map((e) => (
            <li key={e.id} className="flex justify-between gap-2">
              <span className="truncate">{e.name}</span>
              <span className="shrink-0 text-muted tabular-nums">{e.grams !== undefined ? `${e.grams} g` : e.servings !== undefined ? `${e.servings} portion${e.servings === 1 ? '' : 's'}` : `${e.kcal} kcal`}</span>
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted">Nutrition is saved as it is now, so the meal adds exactly what you logged.</p>
      </div>
    </BottomSheet>
  );
}

/** Choose how many snack sections you have and where they sit between meals. */
export function MealSlotsSheet({ onClose }: { onClose: () => void }) {
  const { profile, saveProfile } = useProfile();
  const [slots, setSlots] = useState<MealSlotConfig[]>(() => mealSlots(profile));
  const isCore = (id: string) => (CORE_MEALS as readonly string[]).includes(id);
  const move = (i: number, d: -1 | 1) =>
    setSlots((cur) => {
      const next = [...cur];
      const j = i + d;
      if (j < 0 || j >= next.length) return cur;
      [next[i], next[j]] = [next[j]!, next[i]!];
      return next;
    });

  return (
    <BottomSheet
      open
      onClose={onClose}
      title="Meal sections"
      footer={
        <Button
          block
          onClick={() => {
            saveProfile({ ...profile, mealSlots: slots.map((s) => ({ ...s, label: s.label.trim() || 'Snack' })) });
            onClose();
          }}
        >
          Save sections
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-2">
          {SLOT_PRESETS.map((p) => (
            <Chip key={p.id} className="min-h-10" onClick={() => setSlots(p.slots.map((s) => ({ ...s })))}>
              {p.label}
            </Chip>
          ))}
        </div>
        <ul className="flex flex-col gap-2">
          {slots.map((s, i) => (
            <li key={s.id} className="flex items-center gap-1 rounded-xl border border-border/60 bg-surface p-1.5">
              <div className="flex flex-col">
                <IconButton label={`Move ${s.label} up`} className="size-8" onClick={() => move(i, -1)} disabled={i === 0}>
                  <ArrowUp className="size-4" />
                </IconButton>
                <IconButton label={`Move ${s.label} down`} className="size-8" onClick={() => move(i, 1)} disabled={i === slots.length - 1}>
                  <ArrowDown className="size-4" />
                </IconButton>
              </div>
              {isCore(s.id) ? (
                <span className="flex-1 px-2 font-semibold">{s.label}</span>
              ) : (
                <label className="flex min-h-11 flex-1 items-center rounded-lg border border-border bg-surface-2/60 px-2 focus-within:border-accent">
                  <span className="sr-only">Section name</span>
                  <input
                    value={s.label}
                    onChange={(e) => setSlots((cur) => cur.map((x) => (x.id === s.id ? { ...x, label: e.target.value } : x)))}
                    className="min-w-0 flex-1 bg-transparent outline-none"
                    maxLength={30}
                  />
                </label>
              )}
              {isCore(s.id) ? (
                <span className="w-11 text-center text-[10px] text-muted">meal</span>
              ) : (
                <IconButton label={`Remove ${s.label}`} onClick={() => setSlots((cur) => cur.filter((x) => x.id !== s.id))}>
                  <X className="size-4" />
                </IconButton>
              )}
            </li>
          ))}
        </ul>
        <Button variant="secondary" onClick={() => setSlots((cur) => [...cur, { id: newSnackId(), label: 'Snack' }])} disabled={slots.length >= 9}>
          <Plus className="size-4" aria-hidden="true" /> Add a snack section
        </Button>
        <p className="text-xs text-muted">
          Breakfast, lunch and dinner always stay. Removing a snack section doesn’t delete anything you logged there; it still shows on those days.
        </p>
      </div>
    </BottomSheet>
  );
}
