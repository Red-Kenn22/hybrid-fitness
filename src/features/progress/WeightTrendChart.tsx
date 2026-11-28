import {
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { addDays, diffDays, formatDayMonth, formatUK } from '../../engines/dates';
import type { TrendPoint } from '../../engines/macros';

interface Row {
  x: number;
  date: string;
  weight: number;
  avg: number;
}

/**
 * Daily scale weight (dots) vs 7-day rolling average (line), on one kg axis.
 * Two series → legend above + a direct label on the trend line's last point.
 */
export function WeightTrendChart({ trend, from, to }: { trend: TrendPoint[]; from: string; to: string }) {
  const rows: Row[] = trend.map((p) => ({ x: diffDays(from, p.date), date: p.date, weight: p.value, avg: p.avg }));
  const span = diffDays(from, to);
  const values = trend.flatMap((p) => [p.value, p.avg]);
  const min = Math.floor(Math.min(...values) - 0.5);
  const max = Math.ceil(Math.max(...values) + 0.5);
  const last = rows[rows.length - 1];
  const tickCount = 5;
  const ticks = Array.from({ length: tickCount }, (_, i) => Math.round((span * i) / (tickCount - 1)));

  return (
    <div>
      <ul className="mb-2 flex gap-4 text-xs text-muted" aria-label="Legend">
        <li className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-chart-2" aria-hidden="true" /> Daily weigh-in
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded bg-chart-1" aria-hidden="true" /> 7-day average
        </li>
        <li className="ml-auto">kg</li>
      </ul>
      <div className="h-60 w-full" role="img" aria-label={`Weight trend from ${formatUK(from)} to ${formatUK(to)}`}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} margin={{ top: 8, right: 40, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
            <XAxis
              dataKey="x"
              type="number"
              domain={[0, span]}
              ticks={ticks}
              tickFormatter={(x: number) => formatDayMonth(addDays(from, x))}
              tick={{ fill: 'var(--muted)', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              domain={[min, max]}
              allowDecimals={false}
              tick={{ fill: 'var(--muted)', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              width={34}
              tickFormatter={(v: number) => `${v}`}
            />
            <Tooltip
              cursor={{ stroke: 'var(--muted)', strokeDasharray: '3 3' }}
              content={({ active, payload }) => {
                const row = (payload?.[0] as { payload?: Row } | undefined)?.payload;
                if (!active || !row) return null;
                return (
                  <div className="rounded-xl border border-border bg-surface px-3 py-2 text-xs shadow-lg">
                    <p className="mb-1 font-semibold">{formatUK(row.date)}</p>
                    <p className="flex items-center gap-1.5">
                      <span className="size-2 rounded-full bg-chart-2" /> Weigh-in <span className="ml-auto pl-3 font-semibold tabular-nums">{row.weight.toFixed(1)} kg</span>
                    </p>
                    <p className="flex items-center gap-1.5">
                      <span className="h-0.5 w-3 rounded bg-chart-1" /> 7-day avg <span className="ml-auto pl-3 font-semibold tabular-nums">{row.avg.toFixed(1)} kg</span>
                    </p>
                  </div>
                );
              }}
            />
            <Scatter dataKey="weight" fill="var(--chart-2)" stroke="var(--surface)" strokeWidth={2} shape="circle" isAnimationActive={false} legendType="none" />
            <Line
              dataKey="avg"
              type="monotone"
              stroke="var(--chart-1)"
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 5, stroke: 'var(--surface)', strokeWidth: 2 }}
              isAnimationActive={false}
              label={(props: { x?: number | string; y?: number | string; index?: number }) =>
                last && props.index === rows.length - 1 ? (
                  <text x={Number(props.x) + 6} y={Number(props.y)} dy={4} fill="var(--text)" fontSize={11} fontWeight={600}>
                    {last.avg.toFixed(1)}
                  </text>
                ) : (
                  <g />
                )
              }
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
