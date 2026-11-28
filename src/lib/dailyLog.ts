import { sumMacros, ZERO_MACROS } from '../engines/macros';
import type { DailyLog } from '../types';

export function emptyLog(date: string): DailyLog {
  return { date, meals: [], totals: { ...ZERO_MACROS }, metrics: {}, habits: {}, updatedAt: Date.now() };
}

/** Always recompute denormalised totals before writing a day. */
export function finaliseLog(log: DailyLog): DailyLog {
  return { ...log, totals: sumMacros(log.meals), updatedAt: Date.now() };
}
