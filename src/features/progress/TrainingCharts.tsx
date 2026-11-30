import { Dumbbell } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useProfile } from '../../app/StoreProvider';
import { Card, Chip, EmptyState, Segmented, SectionTitle, Spinner } from '../../components/ui';
import { getExercise } from '../../data/training';
import { addDays, formatDayMonth, formatUK, parseDateKey } from '../../engines/dates';
import { fmtSigned } from '../../engines/measurements';
import { e1rmSeries, rpeByPhase, topLifts, weeklyTotals, weekStart, type WeekTotals } from '../../engines/trainingStats';
import { useWorkoutsSince } from '../../hooks/training';

type Range = '4' | '12' | '26';
type Metric = 'sessions' | 'volume' | 'run';

const METRIC: Record<Metric, { label: string; unit: string; key: keyof WeekTotals; fmt: (n: number) => string }> = {
  sessions: { label: 'Sessions', unit: 'sessions', key: 'sessions', fmt: (n) => `${n}` },
  volume: { label: 'Strength volume', unit: 'kg', key: 'volumeKg', fmt: (n) => n.toLocaleString('en-GB') },
  run: { label: 'Running', unit: 'km', key: 'runKm', fmt: (n) => n.toFixed(1) },
};

const PHASE_LABEL = { menstrual: 'Menstrual', follicular: 'Follicular', ovulatory: 'Ovulatory', luteal: 'Luteal' } as const;

const tooltipBox = 'rounded-xl border border-border bg-surface px-3 py-2 text-xs shadow-lg';

/** Training section of Progress: weekly totals, e1RM per lift, effort by cycle phase. */
export function TrainingCharts({ today }: { today: string }) {
  const { profile } = useProfile();
  const [range, setRange] = useState<Range>('12');
  const from = weekStart(addDays(today, -(Number(range) * 7 - 1)));
  const fromMs = useMemo(() => parseDateKey(from).getTime(), [from]);
  const logs = useWorkoutsSince(fromMs);

  return (
    <section className="flex flex-col gap-4" aria-labelledby="training-progress">
      <div className="flex items-center justify-between gap-2 pt-2">
        <h2 id="training-progress" className="text-lg font-extrabold">
          Training
        </h2>
        <Segmented
          value={range}
          onChange={setRange}
          className="w-56"
          options={[
            { value: '4', label: '4 wk' },
            { value: '12', label: '12 wk' },
            { value: '26', label: '6 mo' },
          ]}
        />
      </div>
      {logs === null ? (
        <Spinner />
      ) : logs.filter((l) => l.status === 'completed').length === 0 ? (
        <Card>
          <EmptyState icon={<Dumbbell className="size-8" />} title="No training in this period">
            Finished workouts, runs and yoga sessions show up here.
          </EmptyState>
        </Card>
      ) : (
        <>
          <WeeklyCard logs={logs} from={from} to={today} />
          <LiftCard logs={logs} />
          {profile.cycleSettings.enabled && <PhaseCard logs={logs} />}
        </>
      )}
    </section>
  );
}

function WeeklyCard({ logs, from, to }: { logs: Parameters<typeof weeklyTotals>[0]; from: string; to: string }) {
  const [metric, setMetric] = useState<Metric>('sessions');
  const rows = useMemo(() => weeklyTotals(logs, from, to), [logs, from, to]);
  const m = METRIC[metric];
  // Exclude the in-progress current week from the average (unless today is Sunday, end of the Mon–Sun week).
  const isPartialWeek = rows.length > 1 && parseDateKey(to).getDay() !== 0;
  const avgRows = isPartialWeek ? rows.slice(0, -1) : rows;
  const total = avgRows.reduce((t, r) => t + (r[m.key] as number), 0);
  const weeks = avgRows.length || 1;
  const avg = total / weeks;

  return (
    <Card>
      <SectionTitle>Weekly training</SectionTitle>
      <Segmented
        value={metric}
        onChange={setMetric}
        className="mb-3"
        options={[
          { value: 'sessions', label: 'Sessions' },
          { value: 'volume', label: 'Volume' },
          { value: 'run', label: 'Running' },
        ]}
      />
      <p className="mb-2 text-sm text-muted">
        <span className="font-semibold text-text tabular-nums">{m.fmt(metric === 'volume' ? Math.round(avg) : Math.round(avg * 10) / 10)}</span> {m.unit} a week on average
        {isPartialWeek && ' (completed weeks)'}
      </p>
      <div className="h-44 w-full" role="img" aria-label={`${m.label} per week`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 4, right: 4, bottom: 0, left: 0 }} barCategoryGap={2}>
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
            <XAxis
              dataKey="week"
              tickFormatter={formatDayMonth}
              tick={{ fill: 'var(--muted)', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              interval="preserveStartEnd"
              minTickGap={18}
            />
            <YAxis tick={{ fill: 'var(--muted)', fontSize: 11 }} axisLine={false} tickLine={false} width={44} allowDecimals={metric === 'run'} tickFormatter={(v: number) => (v >= 10000 ? `${Math.round(v / 1000)}k` : `${v}`)} />
            <Tooltip
              cursor={{ fill: 'var(--surface-2)', opacity: 0.5 }}
              content={({ active, payload }) => {
                const row = (payload?.[0] as { payload?: WeekTotals } | undefined)?.payload;
                if (!active || !row) return null;
                return (
                  <div className={tooltipBox}>
                    <p className="mb-0.5 font-semibold">Week of {formatUK(row.week)}</p>
                    <p className="tabular-nums">
                      {m.label}: <span className="font-semibold">{m.fmt(row[m.key] as number)} {m.unit}</span>
                    </p>
                    <p className="text-muted tabular-nums">{row.minutes} min trained</p>
                  </div>
                );
              }}
            />
            <Bar dataKey={m.key} fill="var(--chart-1)" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>{m.label} per week</caption>
        <tbody>
          {rows.map((r) => (
            <tr key={r.week}>
              <th scope="row">{formatUK(r.week)}</th>
              <td>
                {m.fmt(r[m.key] as number)} {m.unit}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function LiftCard({ logs }: { logs: Parameters<typeof e1rmSeries>[0] }) {
  const lifts = useMemo(() => topLifts(logs, 6), [logs]);
  const [picked, setPicked] = useState<string | null>(null);
  const lift = picked && lifts.includes(picked) ? picked : lifts[0];
  const series = useMemo(() => (lift ? e1rmSeries(logs, lift) : []), [logs, lift]);
  if (!lift) return null;
  const first = series[0];
  const last = series[series.length - 1];
  const values = series.map((p) => p.e1rmKg);
  const min = Math.floor((Math.min(...values) - 2) / 5) * 5;
  const max = Math.ceil((Math.max(...values) + 2) / 5) * 5;
  const step = max - min > 40 ? 20 : max - min > 20 ? 10 : 5;
  const yTicks = Array.from({ length: Math.floor((max - min) / step) + 1 }, (_, i) => min + i * step);

  return (
    <Card>
      <SectionTitle>Estimated 1-rep max</SectionTitle>
      <div className="-mx-4 mb-3 overflow-x-auto px-4 [scrollbar-width:none]">
        <div className="flex w-max gap-1.5" role="tablist" aria-label="Lift">
          {lifts.map((id) => (
            <Chip key={id} selected={id === lift} className="min-h-9 px-3" onClick={() => setPicked(id)} role="tab" aria-selected={id === lift}>
              {getExercise(id)?.name ?? id}
            </Chip>
          ))}
        </div>
      </div>
      {last && (
        <p className="mb-2 text-sm text-muted">
          <span className="text-xl font-extrabold text-text tabular-nums">{last.e1rmKg}</span> kg now
          {first && series.length > 1 && (
            <>
              {' · '}
              <span className="font-semibold text-text tabular-nums">{fmtSigned(last.e1rmKg - first.e1rmKg)} kg</span> since {formatUK(first.date)}
            </>
          )}
        </p>
      )}
      <div className="h-44 w-full" role="img" aria-label={`Estimated one-rep max for ${getExercise(lift)?.name ?? lift}`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={series} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
            <XAxis dataKey="date" tickFormatter={formatDayMonth} tick={{ fill: 'var(--muted)', fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={24} />
            <YAxis domain={[min, max]} ticks={yTicks} tick={{ fill: 'var(--muted)', fontSize: 11 }} axisLine={false} tickLine={false} width={36} />
            <Tooltip
              cursor={{ stroke: 'var(--muted)', strokeDasharray: '3 3' }}
              content={({ active, payload }) => {
                const p = (payload?.[0] as { payload?: (typeof series)[number] } | undefined)?.payload;
                if (!active || !p) return null;
                return (
                  <div className={tooltipBox}>
                    <p className="mb-0.5 font-semibold">{formatUK(p.date)}</p>
                    <p className="tabular-nums">
                      e1RM <span className="font-semibold">{p.e1rmKg} kg</span>
                    </p>
                    <p className="text-muted tabular-nums">
                      from {p.weightKg} kg × {p.reps}
                    </p>
                  </div>
                );
              }}
            />
            <Line
              dataKey="e1rmKg"
              type="monotone"
              stroke="var(--chart-1)"
              strokeWidth={2}
              dot={{ r: 4, fill: 'var(--chart-1)', stroke: 'var(--surface)', strokeWidth: 2 }}
              activeDot={{ r: 6, stroke: 'var(--surface)', strokeWidth: 2 }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-1 text-xs text-muted">Best set each session, estimated with the Epley formula. Warm-ups excluded.</p>
    </Card>
  );
}

function PhaseCard({ logs }: { logs: Parameters<typeof rpeByPhase>[0] }) {
  const strengthRows = useMemo(() => rpeByPhase(logs, 'strength').map((r) => ({ ...r, label: PHASE_LABEL[r.phase] })), [logs]);
  const runRows = useMemo(() => rpeByPhase(logs, 'run').map((r) => ({ ...r, label: PHASE_LABEL[r.phase] })), [logs]);
  const strengthTotal = strengthRows.reduce((t, r) => t + r.sessions, 0);
  const runTotal = runRows.reduce((t, r) => t + r.sessions, 0);
  const [kind, setKind] = useState<'strength' | 'run'>(() => (runTotal > strengthTotal ? 'run' : 'strength'));
  const rows = kind === 'strength' ? strengthRows : runRows;
  const withData = rows.filter((r) => r.sessions > 0).length;

  return (
    <Card>
      <SectionTitle>Effort by cycle phase</SectionTitle>
      <Segmented
        value={kind}
        onChange={setKind}
        className="mb-3"
        options={[
          { value: 'strength', label: `Strength (${strengthTotal})` },
          { value: 'run', label: `Running (${runTotal})` },
        ]}
      />
      {withData < 2 ? (
        <p className="text-sm text-muted">
          Log RPE on {kind === 'strength' ? 'strength workouts' : 'runs'}. Once you have sessions in at least two phases, you’ll see how effort feels across your cycle.
        </p>
      ) : (
        <>
          <div className="h-40 w-full" role="img" aria-label={`Average ${kind} session RPE by cycle phase`}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rows} margin={{ top: 16, right: 4, bottom: 0, left: 0 }} barCategoryGap="30%">
                <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
                <XAxis dataKey="label" tick={{ fill: 'var(--muted)', fontSize: 11 }} axisLine={false} tickLine={false} interval={0} />
                <YAxis domain={[0, 10]} ticks={[0, 5, 10]} tick={{ fill: 'var(--muted)', fontSize: 11 }} axisLine={false} tickLine={false} width={24} />
                <Tooltip
                  cursor={{ fill: 'var(--surface-2)', opacity: 0.5 }}
                  content={({ active, payload }) => {
                    const r = (payload?.[0] as { payload?: (typeof rows)[number] } | undefined)?.payload;
                    if (!active || !r) return null;
                    return (
                      <div className={tooltipBox}>
                        <p className="mb-0.5 font-semibold">{r.label}</p>
                        <p className="tabular-nums">{r.avgRpe !== null ? `Average RPE ${r.avgRpe}` : 'No sessions with RPE'}</p>
                        <p className="text-muted">{r.sessions} session{r.sessions === 1 ? '' : 's'}</p>
                      </div>
                    );
                  }}
                />
                <Bar
                  dataKey="avgRpe"
                  fill="var(--chart-2)"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={40}
                  isAnimationActive={false}
                  label={{ position: 'top', fill: 'var(--text)', fontSize: 11, formatter: (v: unknown) => (typeof v === 'number' ? v.toFixed(1) : '') }}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-1 text-xs text-muted">
            Average {kind === 'strength' ? 'strength set RPE' : 'run RPE'} ({rows.map((r) => `${r.label.toLowerCase()} ${r.sessions}`).join(', ')} sessions). Strength and running are shown separately because they use different RPE scales. Patterns are personal and need a few cycles of data. This isn’t medical advice.
          </p>
        </>
      )}
    </Card>
  );
}
