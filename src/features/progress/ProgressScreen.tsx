import { Scale, Table2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSelectedDate } from '../../app/DateProvider';
import { ScreenHeader } from '../../components/AppShell';
import { Card, EmptyState, Segmented, SectionTitle, Spinner } from '../../components/ui';
import { addDays, formatUK } from '../../engines/dates';
import { rollingAverage, weeklyRateOfChange } from '../../engines/macros';
import { useLogRange } from '../../hooks/data';
import { BodySummaryCard, PhotosSummaryCard } from './BodyCards';
import { HealthCharts } from './HealthCharts';
import { TrainingCharts } from './TrainingCharts';
import { WeightTrendChart } from './WeightTrendChart';

type Range = '30' | '90' | '180';

const fmtSigned = (n: number, digits = 1) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(digits)}`;

export default function ProgressScreen() {
  const { today } = useSelectedDate();
  const [range, setRange] = useState<Range>('30');
  const [showTable, setShowTable] = useState(false);
  const from = addDays(today, -(Number(range) - 1));
  // Fetch 6 extra days so the first visible point already has a full 7-day window.
  const logs = useLogRange(addDays(from, -6), today);

  const trend = useMemo(() => {
    const pts = (logs ?? [])
      .filter((l) => typeof l.metrics.weightKg === 'number')
      .map((l) => ({ date: l.date, value: l.metrics.weightKg as number }));
    return rollingAverage(pts).filter((p) => p.date >= from);
  }, [logs, from]);

  const first = trend[0];
  const last = trend[trend.length - 1];
  const rate = weeklyRateOfChange(trend);

  return (
    <div className="flex flex-col gap-4">
      <ScreenHeader title="Progress" />
      <Segmented
        value={range}
        onChange={setRange}
        options={[
          { value: '30', label: '30 days' },
          { value: '90', label: '90 days' },
          { value: '180', label: '6 months' },
        ]}
      />

      {logs === null ? (
        <Spinner />
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2">
            <Stat label="Trend weight" value={last ? `${last.avg.toFixed(1)}` : '—'} unit="kg" />
            <Stat label={`Change (${range} d)`} value={first && last ? fmtSigned(last.avg - first.avg) : '—'} unit="kg" />
            <Stat label="Weekly rate" value={rate !== null ? fmtSigned(rate, 2) : '—'} unit="kg/wk" />
          </div>

          <Card>
            <SectionTitle
              action={
                trend.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowTable((s) => !s)}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm text-muted hover:text-text"
                    aria-pressed={showTable}
                  >
                    <Table2 className="size-4" aria-hidden="true" /> {showTable ? 'Chart' : 'Table'}
                  </button>
                )
              }
            >
              Scale weight
            </SectionTitle>
            {trend.length < 2 ? (
              <EmptyState icon={<Scale className="size-8" />} title="Not enough weigh-ins yet">
                Log your weight on the Today tab. The 7-day average smooths out daily water swings.
              </EmptyState>
            ) : showTable ? (
              <div className="max-h-72 overflow-y-auto">
                <table className="w-full text-sm tabular-nums">
                  <thead className="sticky top-0 bg-surface text-left text-xs text-muted">
                    <tr>
                      <th className="py-2 font-medium">Date</th>
                      <th className="py-2 text-right font-medium">Weigh-in</th>
                      <th className="py-2 text-right font-medium">7-day avg</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {[...trend].reverse().map((p) => (
                      <tr key={p.date}>
                        <td className="py-2">{formatUK(p.date)}</td>
                        <td className="py-2 text-right">{p.value.toFixed(1)} kg</td>
                        <td className="py-2 text-right font-semibold">{p.avg.toFixed(1)} kg</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <WeightTrendChart trend={trend} from={from} to={today} />
            )}
          </Card>

          <HealthCharts logs={logs} from={from} to={today} />
          <BodySummaryCard />
          <PhotosSummaryCard />
          <TrainingCharts today={today} />
        </>
      )}
    </div>
  );
}

function Stat({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <Card className="px-3 py-3 text-center">
      <p className="text-xl font-extrabold tabular-nums">{value}</p>
      <p className="text-[11px] text-muted">{unit}</p>
      <p className="mt-1 text-[11px] font-medium text-muted">{label}</p>
    </Card>
  );
}
