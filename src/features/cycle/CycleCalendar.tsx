import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { IconButton, cx } from '../../components/ui';
import { getCycleStatus } from '../../engines/cycle';
import { addDays, monthLabel, parseDateKey, toDateKey } from '../../engines/dates';
import { useLogRange } from '../../hooks/data';
import type { CycleRecord, CycleSettings } from '../../types';
import { PHASE_COLOR } from './phaseStyle';

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export function CycleCalendar({
  cycles,
  settings,
  today,
  onSelectDay,
}: {
  cycles: CycleRecord[];
  settings: CycleSettings;
  today: string;
  onSelectDay: (date: string) => void;
}) {
  const t = parseDateKey(today);
  const [ym, setYm] = useState({ y: t.getFullYear(), m: t.getMonth() });

  const { days, first, last } = useMemo(() => {
    const firstOfMonth = new Date(ym.y, ym.m, 1, 12);
    const lastOfMonth = new Date(ym.y, ym.m + 1, 0, 12);
    const lead = (firstOfMonth.getDay() + 6) % 7; // Monday-first (UK)
    const first = toDateKey(firstOfMonth);
    const last = toDateKey(lastOfMonth);
    const cells: (string | null)[] = Array.from({ length: lead }, () => null);
    for (let k = first; k <= last; k = addDays(k, 1)) cells.push(k);
    while (cells.length % 7) cells.push(null);
    return { days: cells, first, last };
  }, [ym]);

  const logs = useLogRange(first, last);
  const checkIns = useMemo(() => new Set((logs ?? []).filter((l) => l.cycle && (l.cycle.flow || l.cycle.symptoms.length || l.cycle.energy)).map((l) => l.date)), [logs]);

  const shift = (delta: number) =>
    setYm(({ y, m }) => {
      const d = new Date(y, m + delta, 1);
      return { y: d.getFullYear(), m: d.getMonth() };
    });

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <IconButton label="Previous month" onClick={() => shift(-1)}>
          <ChevronLeft className="size-5" />
        </IconButton>
        <p className="font-semibold">{monthLabel(ym.y, ym.m)}</p>
        <IconButton label="Next month" onClick={() => shift(1)}>
          <ChevronRight className="size-5" />
        </IconButton>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center" role="grid" aria-label={`Cycle calendar, ${monthLabel(ym.y, ym.m)}`}>
        {WEEKDAYS.map((d, i) => (
          <div key={i} className="pb-1 text-xs font-semibold text-muted" role="columnheader">
            {d}
          </div>
        ))}
        {days.map((date, i) => {
          if (!date) return <div key={`e${i}`} />;
          const s = getCycleStatus(date, cycles, settings, today);
          const logged = s?.isLoggedPeriod ?? false;
          const predictedPeriod = !!s && !logged && s.phase === 'menstrual' && date > today;
          const ovulatory = s?.phase === 'ovulatory';
          const isToday = date === today;
          return (
            <button
              key={date}
              type="button"
              role="gridcell"
              onClick={() => onSelectDay(date)}
              aria-label={`${parseDateKey(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}${s ? `, ${s.phase}${logged ? ', period logged' : predictedPeriod ? ', predicted period' : ''}` : ''}`}
              className={cx(
                'relative flex aspect-square min-h-11 flex-col items-center justify-center rounded-xl text-sm tabular-nums transition active:scale-95',
                logged && 'bg-menstrual font-bold text-white',
                predictedPeriod && 'border-2 border-dashed border-menstrual',
                ovulatory && !logged && 'bg-ovulatory/20',
                isToday && !logged && 'ring-2 ring-text',
                isToday && logged && 'ring-2 ring-text ring-offset-2 ring-offset-surface',
                date > today && !predictedPeriod && 'text-muted',
              )}
            >
              {parseDateKey(date).getDate()}
              {s && !logged && !predictedPeriod && (
                <span className="absolute bottom-1 h-0.5 w-4 rounded-full" style={{ background: PHASE_COLOR[s.phase] }} aria-hidden="true" />
              )}
              {checkIns.has(date) && (
                <span className={cx('absolute top-1 right-1 size-1.5 rounded-full', logged ? 'bg-white' : 'bg-text')} aria-hidden="true" />
              )}
            </button>
          );
        })}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <li className="flex items-center gap-1.5">
          <span className="size-3 rounded bg-menstrual" /> Period
        </li>
        <li className="flex items-center gap-1.5">
          <span className="size-3 rounded border-2 border-dashed border-menstrual" /> Predicted
        </li>
        <li className="flex items-center gap-1.5">
          <span className="size-3 rounded bg-ovulatory/40" /> Ovulatory
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-0.5 w-3 rounded bg-follicular" /> Follicular
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-0.5 w-3 rounded bg-luteal" /> Luteal
        </li>
        <li className="flex items-center gap-1.5">
          <span className="size-1.5 rounded-full bg-text" /> Check-in
        </li>
      </ul>
    </div>
  );
}
