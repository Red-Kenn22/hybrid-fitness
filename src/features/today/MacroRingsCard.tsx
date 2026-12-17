import { Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { MacroRing } from '../../components/MacroRing';
import { Card, cx } from '../../components/ui';
import type { MacroTargets, Macros } from '../../types';

export function MacroRingsCard({ totals, targets }: { totals: Macros; targets: MacroTargets }) {
  const remainingKcal = Math.round(targets.kcal - totals.kcal);

  return (
    <Card className="p-5">
      <div className="flex items-center gap-4">
        <MacroRing value={totals.kcal} target={targets.kcal} label="Calories" unit="kcal" color="var(--kcal)" size={92} stroke={8.5} large compact />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-muted">Calories</p>
          <p className={cx('mt-0.5 text-[22px] leading-tight font-bold tracking-[-0.025em] tabular-nums', remainingKcal < 0 && 'text-danger')}>
            {remainingKcal >= 0
              ? `${remainingKcal.toLocaleString('en-GB')} kcal left`
              : `${(-remainingKcal).toLocaleString('en-GB')} kcal over`}
          </p>
          <p className="mt-1 text-xs text-muted tabular-nums">
            {Math.round(totals.kcal).toLocaleString('en-GB')} of {targets.kcal.toLocaleString('en-GB')} kcal eaten
          </p>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2 border-t border-[color:var(--card-border)] pt-4">
        <MacroRing value={totals.proteinG} target={targets.proteinG} label="Protein" color="var(--protein)" size={76} stroke={6.5} />
        <MacroRing value={totals.carbsG} target={targets.carbsG} label="Carbs" color="var(--carbs)" size={76} stroke={6.5} />
        <MacroRing value={totals.fatG} target={targets.fatG} label="Fat" color="var(--fat)" size={76} stroke={6.5} />
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-[color:var(--card-border)] pt-3.5">
        <p className="text-sm text-muted">
          Fibre <span className="font-semibold text-text tabular-nums">{Math.round(totals.fibreG)}</span> / {targets.fibreG} g
        </p>
        <Link
          to="/food"
          className="btn-primary-glow inline-flex min-h-10 items-center gap-1.5 rounded-full bg-accent px-4 text-sm font-semibold text-accent-ink transition active:scale-[0.98]"
        >
          <Plus className="size-4" aria-hidden="true" /> Log food
        </Link>
      </div>
    </Card>
  );
}
