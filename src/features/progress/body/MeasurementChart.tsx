import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { addDays, diffDays, formatDayMonth, formatMonthYearShort, formatUK } from '../../../engines/dates';
import { linearTrend, type SeriesPoint } from '../../../engines/measurements';

interface Row {
  x: number;
  date?: string;
  value?: number;
  trend?: number;
}

/**
 * One body site over the selected window: measured values (line + dots, soft fill) and a
 * dashed least-squares trend so noisy tape readings still show a direction.
 */
export function MeasurementChart({ points, from, to, label }: { points: SeriesPoint[]; from: string; to: string; label: string }) {
  const span = diffDays(from, to);
  const trend = linearTrend(points);
  const rows: Row[] = points.map((p) => ({ x: diffDays(from, p.date), date: p.date, value: p.value }));
  const first = points[0];
  const last = points[points.length - 1];
  if (trend && first && last) {
    // Trend values only at its two ends; connectNulls draws the straight line between them.
    const a = rows.find((r) => r.date === first.date);
    const b = rows.find((r) => r.date === last.date);
    if (a) a.trend = round2(trend.at(first.date));
    if (b) b.trend = round2(trend.at(last.date));
  }

  const values = points.flatMap((p) => [p.value]);
  const min = Math.floor((Math.min(...values) - 0.5) * 2) / 2;
  const max = Math.ceil((Math.max(...values) + 0.5) * 2) / 2;
  const ticks = Array.from({ length: 5 }, (_, i) => Math.round((span * i) / 4));
  const fmtX = (x: number) => (span > 120 ? formatMonthYearShort(addDays(from, x)) : formatDayMonth(addDays(from, x)));

  return (
    <div>
      <ul className="mb-2 flex gap-4 text-xs text-muted" aria-label="Legend">
        <li className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-chart-1" aria-hidden="true" /> {label}
        </li>
        {trend && (
          <li className="flex items-center gap-1.5">
            <span className="w-4 border-t-2 border-dashed border-muted" aria-hidden="true" /> Trend
          </li>
        )}
        <li className="ml-auto">cm</li>
      </ul>
      <div className="h-56 w-full" role="img" aria-label={`${label} from ${formatUK(from)} to ${formatUK(to)}`}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id="measureFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.22} />
                <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
            <XAxis
              dataKey="x"
              type="number"
              domain={[0, span]}
              ticks={ticks}
              tickFormatter={fmtX}
              tick={{ fill: 'var(--muted)', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              domain={[min, max]}
              tick={{ fill: 'var(--muted)', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              width={38}
              tickFormatter={(v: number) => (Number.isInteger(v) ? `${v}` : v.toFixed(1))}
            />
            <Tooltip
              cursor={{ stroke: 'var(--muted)', strokeDasharray: '3 3' }}
              content={({ active, payload }) => {
                const row = (payload?.[0] as { payload?: Row } | undefined)?.payload;
                if (!active || !row?.date || row.value === undefined) return null;
                return (
                  <div className="rounded-xl border border-border bg-surface px-3 py-2 text-xs shadow-lg">
                    <p className="font-semibold">{formatUK(row.date)}</p>
                    <p className="tabular-nums">
                      {label}: <span className="font-semibold">{row.value.toFixed(1)} cm</span>
                    </p>
                  </div>
                );
              }}
            />
            <Area dataKey="value" type="linear" stroke="none" fill="url(#measureFill)" baseValue={min} isAnimationActive={false} />
            <Line
              dataKey="trend"
              type="linear"
              stroke="var(--muted)"
              strokeWidth={1.5}
              strokeDasharray="5 4"
              dot={false}
              activeDot={false}
              connectNulls
              isAnimationActive={false}
            />
            <Line
              dataKey="value"
              type="linear"
              stroke="var(--chart-1)"
              strokeWidth={2.5}
              dot={{ r: 4, fill: 'var(--chart-1)', stroke: 'var(--surface)', strokeWidth: 2 }}
              activeDot={{ r: 6, stroke: 'var(--surface)', strokeWidth: 2 }}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

const round2 = (n: number) => Math.round(n * 100) / 100;
