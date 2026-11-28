import { cx } from '../../components/ui';
import type { Macros } from '../../types';

const fmt = (n: number) => (Math.round(n * 10) / 10).toString();

export function MacroLine({ m, className }: { m: Pick<Macros, 'proteinG' | 'carbsG' | 'fatG'>; className?: string }) {
  return (
    <p className={cx('flex gap-3 text-xs tabular-nums', className)}>
      <span>
        <span className="font-semibold text-protein">P</span> {fmt(m.proteinG)}g
      </span>
      <span>
        <span className="font-semibold text-carbs">C</span> {fmt(m.carbsG)}g
      </span>
      <span>
        <span className="font-semibold text-fat">F</span> {fmt(m.fatG)}g
      </span>
    </p>
  );
}
