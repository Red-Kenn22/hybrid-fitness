import type { CyclePhase, CycleRecord, CycleSettings } from '../types';
import { addDays, diffDays, todayKey } from './dates';

/** Gaps outside this range are treated as missed logs rather than real cycle lengths. */
export const MIN_VALID_CYCLE = 15;
export const MAX_VALID_CYCLE = 60;
export const MIN_CYCLES_FOR_MEDIAN = 3;
export const MAX_CYCLES_FOR_MEDIAN = 6;
/** The luteal phase is relatively stable at ~14 days, so ovulation ≈ length − 14. */
export const LUTEAL_LENGTH = 14;

export function median(values: readonly number[]): number {
  if (values.length === 0) return NaN;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? (s[mid] as number) : ((s[mid - 1] as number) + (s[mid] as number)) / 2;
}

export function sortCycles(cycles: readonly CycleRecord[]): CycleRecord[] {
  return [...cycles].sort((a, b) => a.startDate.localeCompare(b.startDate));
}

/** Recalculate `lengthDays` from consecutive start dates. The latest cycle has no length. */
export function recomputeCycleLengths(cycles: readonly CycleRecord[]): CycleRecord[] {
  const sorted = sortCycles(cycles);
  return sorted.map((c, i) => {
    const next = sorted[i + 1];
    const { lengthDays: _drop, ...rest } = c;
    return next ? { ...rest, lengthDays: diffDays(c.startDate, next.startDate) } : rest;
  });
}

/** Completed, plausible cycle lengths, most recent first. */
export function completedCycleLengths(cycles: readonly CycleRecord[]): number[] {
  return recomputeCycleLengths(cycles)
    .map((c) => c.lengthDays)
    .filter((n): n is number => n !== undefined && n >= MIN_VALID_CYCLE && n <= MAX_VALID_CYCLE)
    .reverse();
}

export interface LengthEstimate {
  length: number;
  basedOn: number;
  source: 'history' | 'default';
}

/** Rolling median of the last 3–6 completed cycles; falls back to the user's default. */
export function estimateCycleLength(cycles: readonly CycleRecord[], fallback: number): LengthEstimate {
  const lengths = completedCycleLengths(cycles).slice(0, MAX_CYCLES_FOR_MEDIAN);
  if (lengths.length < MIN_CYCLES_FOR_MEDIAN) return { length: fallback, basedOn: 0, source: 'default' };
  return { length: Math.round(median(lengths)), basedOn: lengths.length, source: 'history' };
}

/** Median logged period length (needs ≥2 periods with an end date). */
export function estimatePeriodLength(cycles: readonly CycleRecord[], fallback: number): number {
  const lengths = sortCycles(cycles)
    .filter((c) => c.endDate && c.endDate >= c.startDate)
    .map((c) => diffDays(c.startDate, c.endDate as string) + 1)
    .filter((n) => n >= 1 && n <= 12)
    .slice(-MAX_CYCLES_FOR_MEDIAN);
  return lengths.length >= 2 ? Math.round(median(lengths)) : fallback;
}

export function ovulationDayFor(cycleLength: number): number {
  return Math.max(cycleLength - LUTEAL_LENGTH, 1);
}

/** Classify a 1-based cycle day. Menstrual takes precedence over an early ovulation window. */
export function classifyCycleDay(cycleDay: number, cycleLength: number, periodLength: number): CyclePhase {
  if (cycleDay <= periodLength) return 'menstrual';
  const ov = ovulationDayFor(cycleLength);
  if (cycleDay >= ov - 1 && cycleDay <= ov + 1) return 'ovulatory';
  if (cycleDay < ov - 1) return 'follicular';
  return 'luteal';
}

export interface CycleStatus {
  date: string;
  cycleDay: number;
  phase: CyclePhase;
  cycleLength: number;
  periodLength: number;
  lengthSource: LengthEstimate['source'];
  basedOn: number;
  cycleStart: string;
  nextPeriodStart: string;
  /** Negative when the period is late. */
  daysUntilNextPeriod: number;
  ovulationDate: string;
  isLate: boolean;
  /** True when the date lies in a projected (future) cycle rather than a logged one. */
  predicted: boolean;
  /** True when the date falls inside a logged (or ongoing) period. */
  isLoggedPeriod: boolean;
}

/**
 * Work out cycle day, phase and predictions for any date.
 * Returns null when cycles are empty or the date is before the first logged period.
 */
export function getCycleStatus(
  date: string,
  cycles: readonly CycleRecord[],
  settings: Pick<CycleSettings, 'defaultCycleLength' | 'defaultPeriodLength'>,
  today: string = todayKey(),
): CycleStatus | null {
  const sorted = recomputeCycleLengths(cycles);
  if (sorted.length === 0) return null;

  const estimate = estimateCycleLength(sorted, settings.defaultCycleLength);
  const periodEstimate = estimatePeriodLength(sorted, settings.defaultPeriodLength);

  let idx = -1;
  for (let i = sorted.length - 1; i >= 0; i--) {
    if ((sorted[i] as CycleRecord).startDate <= date) {
      idx = i;
      break;
    }
  }
  if (idx === -1) return null;
  const cycle = sorted[idx] as CycleRecord;
  const isLatest = idx === sorted.length - 1;

  const periodLenFor = (c: CycleRecord) =>
    c.endDate && c.endDate >= c.startDate ? diffDays(c.startDate, c.endDate) + 1 : periodEstimate;

  // Historic cycle: use its real length.
  if (!isLatest && cycle.lengthDays) {
    const cycleDay = diffDays(cycle.startDate, date) + 1;
    const len = cycle.lengthDays;
    const pLen = periodLenFor(cycle);
    const next = sorted[idx + 1] as CycleRecord;
    return {
      date,
      cycleDay,
      phase: classifyCycleDay(cycleDay, len, pLen),
      cycleLength: len,
      periodLength: pLen,
      lengthSource: 'history',
      basedOn: 1,
      cycleStart: cycle.startDate,
      nextPeriodStart: next.startDate,
      daysUntilNextPeriod: diffDays(date, next.startDate),
      ovulationDate: addDays(cycle.startDate, ovulationDayFor(len) - 1),
      isLate: false,
      predicted: false,
      isLoggedPeriod: cycleDay <= pLen && (cycle.endDate !== undefined ? date <= cycle.endDate : true),
    };
  }

  const L = estimate.length;
  const todayCycleDay = diffDays(cycle.startDate, today) + 1;
  const lateToday = todayCycleDay > L;

  // Past/present days in the current logged cycle.
  if (date <= today) {
    const cycleDay = diffDays(cycle.startDate, date) + 1;
    const pLen = periodLenFor(cycle);
    const nextPeriodStart = addDays(cycle.startDate, L);
    const isLate = cycleDay > L;
    const ongoingPeriod = cycle.endDate === undefined && cycleDay <= Math.max(pLen, 1);
    return {
      date,
      cycleDay,
      phase: isLate ? 'luteal' : classifyCycleDay(cycleDay, L, pLen),
      cycleLength: L,
      periodLength: pLen,
      lengthSource: estimate.source,
      basedOn: estimate.basedOn,
      cycleStart: cycle.startDate,
      nextPeriodStart,
      daysUntilNextPeriod: diffDays(date, nextPeriodStart),
      ovulationDate: addDays(cycle.startDate, ovulationDayFor(L) - 1),
      isLate,
      predicted: false,
      isLoggedPeriod: cycle.endDate !== undefined ? date <= cycle.endDate : ongoingPeriod,
    };
  }

  // Future days: project forward. If the period is already late, assume it starts tomorrow.
  const anchor = lateToday ? addDays(today, 1) : cycle.startDate;
  const offset = diffDays(anchor, date);
  const k = Math.floor(offset / L);
  const projectedStart = addDays(anchor, k * L);
  const cycleDay = offset - k * L + 1;
  const pLen = k === 0 && !lateToday ? periodLenFor(cycle) : periodEstimate;
  const nextPeriodStart = addDays(projectedStart, L);
  const inCurrentCycle = k === 0 && !lateToday;
  return {
    date,
    cycleDay,
    phase: classifyCycleDay(cycleDay, L, pLen),
    cycleLength: L,
    periodLength: pLen,
    lengthSource: estimate.source,
    basedOn: estimate.basedOn,
    cycleStart: projectedStart,
    nextPeriodStart,
    daysUntilNextPeriod: diffDays(date, nextPeriodStart),
    ovulationDate: addDays(projectedStart, ovulationDayFor(L) - 1),
    isLate: false,
    predicted: !inCurrentCycle,
    isLoggedPeriod: false,
  };
}

/** The next predicted period start relative to `today`. */
export function predictNextPeriod(
  cycles: readonly CycleRecord[],
  settings: Pick<CycleSettings, 'defaultCycleLength' | 'defaultPeriodLength'>,
  today: string = todayKey(),
): string | null {
  const status = getCycleStatus(today, cycles, settings, today);
  if (!status) return null;
  return status.isLate ? addDays(today, 1) : status.nextPeriodStart;
}

export interface PhaseCue {
  title: string;
  training: string;
  body: string;
}

export const PHASE_LABELS: Record<CyclePhase, string> = {
  menstrual: 'Menstrual',
  follicular: 'Follicular',
  ovulatory: 'Ovulatory',
  luteal: 'Luteal',
};

/** Short, non-medical context cues. Everyone's pattern differs — these are prompts, not rules. */
export const PHASE_CUES: Record<CyclePhase, PhaseCue> = {
  menstrual: {
    title: 'Period',
    training: 'Train by feel — RPE-based sessions or mobility are fine if energy is low.',
    body: 'Keep fluids and iron-rich foods up. Cramps often ease with gentle movement.',
  },
  follicular: {
    title: 'Building energy',
    training: 'Often a good window to push intensity, add volume or test a PR.',
    body: 'Many people find recovery feels quicker and appetite steadier now.',
  },
  ovulatory: {
    title: 'Peak window',
    training: 'Energy often peaks — warm up thoroughly before heavy or explosive work.',
    body: 'Strength may feel high; prioritise good technique on top sets.',
  },
  luteal: {
    title: 'Winding down',
    training: 'Higher body temperature can make hard cardio feel tougher — adjust pace targets.',
    body: 'Appetite and water retention commonly rise; trust your 7-day weight trend, not single weigh-ins.',
  },
};

export const EXTENDED_LATE_DAYS = 14;
export const EXTENDED_CYCLE_DAYS = 45;

/** Calm, non-medical prompt when a period is noticeably delayed (e.g. stress or low energy availability). */
export function extendedLateNote(status: Pick<CycleStatus, 'isLate' | 'daysUntilNextPeriod' | 'cycleDay'>): string | null {
  if (!status.isLate) return null;
  if (-status.daysUntilNextPeriod >= EXTENDED_LATE_DAYS || status.cycleDay > EXTENDED_CYCLE_DAYS) {
    return 'Your cycle is noticeably longer than usual. Stress, heavy training or under-fuelling (low energy availability) can delay periods — if this persists, consider checking in with your GP.';
  }
  return null;
}

export const SYMPTOM_OPTIONS = [
  'Cramps',
  'Headache',
  'Bloating',
  'Tender breasts',
  'Back pain',
  'Acne',
  'Fatigue',
  'Low mood',
  'Anxious',
  'Cravings',
  'Poor sleep',
  'Nausea',
] as const;

/**
 * Validate changing a logged period's dates. Returns an error message, or null if OK.
 * Rules: dates not in the future, end on/after start, only the latest period may be left
 * open (no end date), and periods can't overlap or share a start day.
 */
export function periodEditError(
  cycles: readonly CycleRecord[],
  id: string,
  startDate: string,
  endDate: string | undefined,
  today: string,
): string | null {
  if (startDate > today || (endDate && endDate > today)) return 'Dates can’t be in the future.';
  if (endDate && endDate < startDate) return 'The end date can’t be before the start.';
  const others = cycles.filter((c) => c.id !== id);
  if (others.some((c) => c.startDate === startDate)) return 'Another period already starts on that day.';
  if (!endDate && others.some((c) => c.startDate > startDate)) return 'Only your most recent period can be left without an end date.';
  const end = endDate ?? today;
  for (const c of others) {
    const cEnd = c.endDate ?? c.startDate;
    if (startDate <= cEnd && c.startDate <= end) return `That overlaps the period starting ${c.startDate.split('-').reverse().join('/')}.`;
  }
  return null;
}
