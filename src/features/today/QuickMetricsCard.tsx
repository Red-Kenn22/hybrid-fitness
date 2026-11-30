import { Droplets, Minus, Plus } from 'lucide-react';
import { NumInput } from '../../components/NumInput';
import { Button, Card, IconButton, SectionTitle } from '../../components/ui';
import { effectiveSteps } from '../../engines/healthSync';
import type { DailyLog, DailyMetrics, MacroTargets } from '../../types';

export function QuickMetricsCard({
  log,
  update,
  targets,
}: {
  log: DailyLog;
  update: (fn: (l: DailyLog) => DailyLog) => void;
  targets: MacroTargets;
}) {
  const setMetric = <K extends keyof DailyMetrics>(key: K, value: DailyMetrics[K] | undefined) =>
    update((l) => {
      const metrics = { ...l.metrics };
      if (value === undefined) delete metrics[key];
      else metrics[key] = value;
      // Typing a weight replaces one that came from Health Connect.
      if (key === 'weightKg') delete metrics.weightFromHealth;
      return { ...l, metrics };
    });

  const steps = effectiveSteps(log);
  const stepsFromWatch = log.metrics.steps === undefined && steps !== undefined;
  const goal = `Goal ${targets.steps.toLocaleString('en-GB')}`;
  const water = log.metrics.waterMl ?? 0;
  const waterPct = targets.waterMl > 0 ? Math.min(1, water / targets.waterMl) : 0;
  const addWater = (ml: number) => setMetric('waterMl', Math.max(0, water + ml) || undefined);

  return (
    <Card>
      <SectionTitle>Quick log</SectionTitle>
      <div className="grid grid-cols-2 gap-3">
        <NumInput
          label="Weight"
          unit="kg"
          placeholder="—"
          value={log.metrics.weightKg}
          hint={log.metrics.weightFromHealth ? 'From Health Connect' : undefined}
          onCommit={(v) => {
            if (v === undefined || (v >= 30 && v <= 300)) setMetric('weightKg', v === undefined ? undefined : Math.round(v * 10) / 10);
          }}
        />
        <NumInput
          label="Steps"
          decimal={false}
          placeholder="—"
          value={steps}
          hint={stepsFromWatch ? `From your watch · ${goal.toLowerCase()}` : goal}
          onCommit={(v) => setMetric('steps', v === undefined ? undefined : Math.max(0, Math.round(v)))}
        />
      </div>

      <div className="mt-4">
        <div className="mb-2 flex items-baseline justify-between">
          <span className="flex items-center gap-1.5 text-sm font-medium text-muted">
            <Droplets className="size-4 text-water" aria-hidden="true" /> Water
          </span>
          <span className="text-sm tabular-nums">
            <span className="font-semibold">{(water / 1000).toFixed(2)} L</span>
            <span className="text-muted"> / {(targets.waterMl / 1000).toFixed(1)} L</span>
          </span>
        </div>
        <div
          className="h-2.5 overflow-hidden rounded-full bg-surface-2"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={targets.waterMl}
          aria-valuenow={water}
          aria-label="Water intake"
        >
          <div className="h-full rounded-full bg-water transition-all" style={{ width: `${waterPct * 100}%` }} />
        </div>
        <div className="mt-3 flex items-center gap-2">
          <IconButton label="Remove 250 ml" onClick={() => addWater(-250)} disabled={water === 0} className="bg-surface-2">
            <Minus className="size-5" />
          </IconButton>
          <Button variant="secondary" className="flex-1" onClick={() => addWater(250)}>
            <Plus className="size-4" aria-hidden="true" /> 250 ml
          </Button>
          <Button variant="secondary" className="flex-1" onClick={() => addWater(500)}>
            <Plus className="size-4" aria-hidden="true" /> 500 ml
          </Button>
        </div>
      </div>
    </Card>
  );
}
