import { useMemo } from 'react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card, SectionTitle } from '../../components/ui';
import { addDays, diffDays, formatDayMonth, formatUK } from '../../engines/dates';
import { fmtSleep } from '../../engines/healthSync';
import type { DailyLog } from '../../types';

interface Row {
  x: number;
  date: string;
  v: number;
}

const axisTick = { fill: 'var(--muted)', fontSize: 11 };

/** Sleep and resting heart rate from Health Connect, as two separate single-series charts. */
export function HealthCharts({ logs, from, to }: { logs: readonly DailyLog[]; from: string; to: string }) {
  const { sleep, rhr } = useMemo(() => {
    const visible = logs.filter((l) => l.date >= from && l.health);
    const row = (l: DailyLog, v: number): Row => ({ x: diffDays(from, l.date), date: l.date, v });
    return {
      sleep: visible.filter((l) => l.health?.sleepMin).map((l) => row(l, l.health!.sleepMin! / 60)),
      rhr: visible.filter((l) => l.health?.restingHr).map((l) => row(l, l.health!.restingHr!)),
    };
  }, [logs, from]);

  if (!sleep.length && !rhr.length) return null;
  const span = diffDays(from, to);
  const ticks = Array.from({ length: 5 }, (_, i) => Math.round((span * i) / 4));
  const avg = (rows: Row[]) => rows.reduce((t, r) => t + r.v, 0) / rows.length;
  // Resting HR axis on round 5 bpm steps around the data.
  const hrValues = rhr.map((r) => r.v);
  const hrLo = Math.floor((Math.min(...hrValues) - 2) / 5) * 5;
  const hrHi = Math.ceil((Math.max(...hrValues) + 2) / 5) * 5;
  const hrTicks = Array.from({ length: (hrHi - hrLo) / 5 + 1 }, (_, i) => hrLo + i * 5);

  const xAxis = (
    <XAxis
      dataKey="x"
      type="number"
      domain={[-0.5, span + 0.5]}
      ticks={ticks}
      tickFormatter={(x: number) => formatDayMonth(addDays(from, x))}
      tick={axisTick}
      axisLine={false}
      tickLine={false}
    />
  );

  return (
    <>
      {sleep.length > 0 && (
        <Card>
          <SectionTitle action={<span className="text-sm text-muted tabular-nums">Avg {fmtSleep(Math.round(avg(sleep) * 60))}</span>}>Sleep</SectionTitle>
          <div className="h-48 w-full" role="img" aria-label={`Hours asleep each night from ${formatUK(from)} to ${formatUK(to)}`}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sleep} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barCategoryGap={2}>
                <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
                {xAxis}
                <YAxis domain={[0, (max: number) => Math.max(9, Math.ceil(max))]} allowDecimals={false} tick={axisTick} axisLine={false} tickLine={false} width={28} unit="h" />
                <Tooltip cursor={{ fill: 'var(--surface-2)' }} content={tip((r) => fmtSleep(Math.round(r.v * 60)))} />
                <Bar dataKey="v" fill="var(--chart-1)" radius={[4, 4, 0, 0]} maxBarSize={14} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      )}
      {rhr.length > 0 && (
        <Card>
          <SectionTitle action={<span className="text-sm text-muted tabular-nums">Avg {Math.round(avg(rhr))} bpm</span>}>Resting heart rate</SectionTitle>
          <div className="h-48 w-full" role="img" aria-label={`Resting heart rate from ${formatUK(from)} to ${formatUK(to)}`}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={rhr} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
                {xAxis}
                <YAxis domain={[hrLo, hrHi]} ticks={hrTicks} tick={axisTick} axisLine={false} tickLine={false} width={28} />
                <Tooltip cursor={{ stroke: 'var(--muted)', strokeDasharray: '3 3' }} content={tip((r) => `${r.v} bpm`)} />
                <Line dataKey="v" stroke="var(--chart-1)" strokeWidth={2} dot={rhr.length < 40 ? { r: 3, fill: 'var(--chart-1)', strokeWidth: 0 } : false} activeDot={{ r: 5, stroke: 'var(--surface)', strokeWidth: 2 }} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
      )}
    </>
  );
}

function tip(format: (r: Row) => string) {
  return function HealthTip({ active, payload }: { active?: boolean; payload?: readonly unknown[] }) {
    const row = (payload?.[0] as { payload?: Row } | undefined)?.payload;
    if (!active || !row) return null;
    return (
      <div className="rounded-xl border border-border bg-surface px-3 py-2 text-xs shadow-lg">
        <p className="font-semibold">{formatUK(row.date)}</p>
        <p className="tabular-nums">{format(row)}</p>
      </div>
    );
  };
}
