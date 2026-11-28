import { Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { MacroRing } from '../../components/MacroRing';
import { Card } from '../../components/ui';
import type { MacroTargets, Macros } from '../../types';

export function MacroRingsCard({ totals, targets }: { totals: Macros; targets: MacroTargets }) {
  return (
    <Card>
      <div className="flex items-center gap-4">
        <MacroRing value={totals.kcal} target={targets.kcal} label="Calories" unit="kcal" color="var(--kcal)" size={116} stroke={11} large />
        <div className="grid flex-1 grid-cols-3 gap-1">
          <MacroRing value={totals.proteinG} target={targets.proteinG} label="Protein" color="var(--protein)" size={64} stroke={7} />
          <MacroRing value={totals.carbsG} target={targets.carbsG} label="Carbs" color="var(--carbs)" size={64} stroke={7} />
          <MacroRing value={totals.fatG} target={targets.fatG} label="Fat" color="var(--fat)" size={64} stroke={7} />
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between border-t border-border/60 pt-3">
        <p className="text-sm text-muted">
          Fibre <span className="font-semibold text-text tabular-nums">{Math.round(totals.fibreG)}</span> / {targets.fibreG} g
        </p>
        <Link
          to="/food"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-ink"
        >
          <Plus className="size-4" aria-hidden="true" /> Log food
        </Link>
      </div>
    </Card>
  );
}
