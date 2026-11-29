import { ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { useSelectedDate } from '../../app/DateProvider';
import { useProfile, useStore } from '../../app/StoreProvider';
import { ScreenHeader } from '../../components/AppShell';
import { Button, Card, SectionTitle, Spinner, TextField } from '../../components/ui';
import {
  estimateCycleLength,
  estimatePeriodLength,
  extendedLateNote,
  getCycleStatus,
  PHASE_CUES,
  PHASE_LABELS,
  recomputeCycleLengths,
} from '../../engines/cycle';
import { diffDays, formatUK } from '../../engines/dates';
import { useCycles } from '../../hooks/data';
import { CycleCalendar } from './CycleCalendar';
import { endPeriod, openPeriod, startPeriod } from './cycleActions';
import { EditPeriodSheet } from './EditPeriodSheet';
import { DayCheckInSheet } from './DayCheckInSheet';
import { PHASE_COLOR } from './phaseStyle';

export default function CycleScreen() {
  const { profile } = useProfile();
  const store = useStore();
  const { today } = useSelectedDate();
  const cycles = useCycles();
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [pickDate, setPickDate] = useState(today);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  if (!cycles) return <Spinner />;

  const settings = profile.cycleSettings;
  const status = getCycleStatus(today, cycles, settings, today);
  const lateNote = status ? extendedLateNote(status) : null;
  const open = openPeriod(cycles);
  const estimate = estimateCycleLength(cycles, settings.defaultCycleLength);
  const periodLen = estimatePeriodLength(cycles, settings.defaultPeriodLength);
  const history = recomputeCycleLengths(cycles).reverse();
  const run = (err: string | null) => setError(err);

  return (
    <div className="flex flex-col gap-4">
      <ScreenHeader title="Cycle" />

      {status ? (
        <Card className="relative overflow-hidden">
          <span className="absolute inset-x-0 top-0 h-1.5" style={{ background: PHASE_COLOR[status.phase] }} aria-hidden="true" />
          <p className="text-xs font-semibold tracking-wide uppercase" style={{ color: PHASE_COLOR[status.phase] }}>
            {PHASE_LABELS[status.phase]} phase
          </p>
          <div className="mt-1 flex items-end justify-between gap-3">
            <p className="text-4xl font-extrabold tabular-nums">
              Day {status.cycleDay}
              <span className="text-base font-medium text-muted"> of ~{status.cycleLength}</span>
            </p>
          </div>
          <p className="mt-2 text-sm">
            {status.isLate
              ? `Period is ${-status.daysUntilNextPeriod} day${status.daysUntilNextPeriod === -1 ? '' : 's'} later than predicted (${formatUK(status.nextPeriodStart)}).`
              : `Next period predicted ${formatUK(status.nextPeriodStart)} — in ${status.daysUntilNextPeriod} day${status.daysUntilNextPeriod === 1 ? '' : 's'}.`}
          </p>
          <p className="mt-2 text-sm text-muted">{PHASE_CUES[status.phase].training}</p>
          {lateNote && <p className="mt-3 rounded-xl bg-fat/15 p-3 text-xs text-fat">{lateNote}</p>}
        </Card>
      ) : (
        <Card>
          <p className="font-semibold">Log your first period</p>
          <p className="text-sm text-muted">Predictions start straight away using your typical {settings.defaultCycleLength}-day cycle.</p>
        </Card>
      )}

      <Card className="flex flex-col gap-3">
        {open && diffDays(open.startDate, today) <= 14 ? (
          <>
            <p className="text-sm">
              Period started <span className="font-semibold">{formatUK(open.startDate)}</span> (day {diffDays(open.startDate, today) + 1}).
            </p>
            <Button block onClick={() => run(endPeriod(store, open, today))}>
              Period ended today
            </Button>
          </>
        ) : (
          <Button block className="bg-menstrual text-white" onClick={() => run(startPeriod(store, cycles, today))}>
            Period started today
          </Button>
        )}
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (pickDate > today) return run('Pick a date that isn’t in the future.');
            run(startPeriod(store, cycles, pickDate));
          }}
        >
          <TextField label="Or log a start on another day" type="date" max={today} value={pickDate} onChange={setPickDate} className="flex-1" />
          <Button type="submit" variant="secondary" className="mb-0.5">
            Log
          </Button>
        </form>
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
      </Card>

      <Card>
        <CycleCalendar cycles={cycles} settings={settings} today={today} onSelectDay={setSelectedDay} />
        <p className="mt-2 text-xs text-muted">Tap a day to log flow, symptoms or energy.</p>
      </Card>

      <Card>
        <SectionTitle>Your averages</SectionTitle>
        <div className="grid grid-cols-2 gap-3 text-center">
          <div className="rounded-xl bg-surface-2/60 p-3">
            <p className="text-2xl font-bold tabular-nums">{estimate.length} d</p>
            <p className="text-xs text-muted">
              Cycle length {estimate.source === 'history' ? `(median of ${estimate.basedOn})` : '(your default)'}
            </p>
          </div>
          <div className="rounded-xl bg-surface-2/60 p-3">
            <p className="text-2xl font-bold tabular-nums">{periodLen} d</p>
            <p className="text-xs text-muted">Period length</p>
          </div>
        </div>
        {estimate.source === 'default' && (
          <p className="mt-2 text-xs text-muted">Log 3 complete cycles to switch predictions to your own median.</p>
        )}
      </Card>

      {history.length > 0 && (
        <Card className="p-0">
          <div className="px-4 pt-4">
            <SectionTitle>History</SectionTitle>
          </div>
          <ul className="divide-y divide-border/60">
            {history.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => setEditingId(c.id)}
                  className="flex min-h-14 w-full items-center justify-between gap-2 px-4 py-2 text-left hover:bg-surface-2/50"
                  aria-label={`Edit period starting ${formatUK(c.startDate)}`}
                >
                  <span>
                    <span className="block font-medium">{formatUK(c.startDate)}</span>
                    <span className="block text-xs text-muted">
                      {c.endDate ? `Period ${diffDays(c.startDate, c.endDate) + 1} days` : 'Period end not logged'}
                      {' · '}
                      {c.lengthDays ? `${c.lengthDays}-day cycle` : 'Current cycle'}
                    </span>
                  </span>
                  <span className="flex items-center gap-1 text-xs text-muted">
                    Edit <ChevronRight className="size-4" aria-hidden="true" />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <p className="px-2 text-center text-xs text-muted">
        Predictions are estimates for training context only — not medical advice or contraception.
      </p>

      {editingId && cycles.find((c) => c.id === editingId) && (
        <EditPeriodSheet cycle={cycles.find((c) => c.id === editingId)!} cycles={cycles} today={today} onClose={() => setEditingId(null)} />
      )}
      <DayCheckInSheet date={selectedDay} cycles={cycles} today={today} onClose={() => setSelectedDay(null)} />
    </div>
  );
}
