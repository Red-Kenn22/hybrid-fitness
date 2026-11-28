import { recomputeCycleLengths } from '../../engines/cycle';
import { persist, type DataStore } from '../../firebase/repositories';
import { newId } from '../../lib/ids';
import type { CycleRecord } from '../../types';

/** Save only the records whose derived fields changed. */
function saveChanged(store: DataStore, before: readonly CycleRecord[], after: readonly CycleRecord[]) {
  const prev = new Map(before.map((c) => [c.id, c]));
  for (const c of after) {
    const old = prev.get(c.id);
    if (!old || old.startDate !== c.startDate || old.endDate !== c.endDate || old.lengthDays !== c.lengthDays) {
      persist(store.cycles.save(c));
    }
  }
}

/** Find a logged period covering `date` (or an ongoing one that started within ~12 days). */
export function periodCovering(cycles: readonly CycleRecord[], date: string): CycleRecord | undefined {
  return cycles.find((c) => c.startDate <= date && (c.endDate ? date <= c.endDate : false));
}

export function startPeriod(store: DataStore, cycles: readonly CycleRecord[], date: string): string | null {
  if (cycles.some((c) => c.startDate === date)) return 'A period already starts on that day.';
  if (periodCovering(cycles, date)) return 'That day is already inside a logged period.';
  const next = recomputeCycleLengths([...cycles, { id: newId(), startDate: date }]);
  saveChanged(store, cycles, next);
  return null;
}

export function endPeriod(store: DataStore, cycle: CycleRecord, date: string): string | null {
  if (date < cycle.startDate) return 'The end date can’t be before the start.';
  persist(store.cycles.save({ ...cycle, endDate: date }));
  return null;
}

export function deleteCycle(store: DataStore, cycles: readonly CycleRecord[], id: string): void {
  persist(store.cycles.remove(id));
  const remaining = cycles.filter((c) => c.id !== id);
  saveChanged(store, remaining, recomputeCycleLengths(remaining));
}

/** The most recent cycle, if its period hasn't been marked as ended. */
export function openPeriod(cycles: readonly CycleRecord[]): CycleRecord | undefined {
  const latest = [...cycles].sort((a, b) => a.startDate.localeCompare(b.startDate)).at(-1);
  return latest && !latest.endDate ? latest : undefined;
}
