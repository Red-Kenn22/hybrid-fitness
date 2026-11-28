import type { CyclePhase } from '../../types';

export const PHASE_COLOR: Record<CyclePhase, string> = {
  menstrual: 'var(--menstrual)',
  follicular: 'var(--follicular)',
  ovulatory: 'var(--ovulatory)',
  luteal: 'var(--luteal)',
};
