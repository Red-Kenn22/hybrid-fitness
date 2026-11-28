export interface CycleRecord {
  id: string;
  /** First day of the period, YYYY-MM-DD. */
  startDate: string;
  /** Last day of bleeding, YYYY-MM-DD (unset while the period is ongoing). */
  endDate?: string;
  /** Days from this start to the next start; only set once the next cycle has begun. */
  lengthDays?: number;
}

export type CyclePhase = 'menstrual' | 'follicular' | 'ovulatory' | 'luteal';
