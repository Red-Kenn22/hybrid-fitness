import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useProfile } from '../../app/StoreProvider';
import { useSelectedDate } from '../../app/DateProvider';
import { Card } from '../../components/ui';
import { extendedLateNote, getCycleStatus, PHASE_CUES, PHASE_LABELS } from '../../engines/cycle';
import { formatUK } from '../../engines/dates';
import { useCycles } from '../../hooks/data';
import { PHASE_COLOR } from '../cycle/phaseStyle';

export function CycleCard({ date }: { date: string }) {
  const { profile } = useProfile();
  const { today } = useSelectedDate();
  const cycles = useCycles();
  if (!cycles) return null;

  const status = getCycleStatus(date, cycles, profile.cycleSettings, today);

  if (!status) {
    return (
      <Link to="/cycle" className="block">
        <Card className="flex items-center justify-between gap-3">
          <div>
            <p className="font-semibold">Cycle tracking is on</p>
            <p className="text-sm text-muted">Log your last period start to see phase context here.</p>
          </div>
          <ChevronRight className="size-5 text-muted" aria-hidden="true" />
        </Card>
      </Link>
    );
  }

  const cue = PHASE_CUES[status.phase];
  const lateNote = extendedLateNote(status);
  const color = PHASE_COLOR[status.phase];
  const nextLabel = status.isLate
    ? `Period ${-status.daysUntilNextPeriod} day${status.daysUntilNextPeriod === -1 ? '' : 's'} later than predicted`
    : status.daysUntilNextPeriod === 0
      ? 'Period predicted today'
      : `Next period in ${status.daysUntilNextPeriod} days · ${formatUK(status.nextPeriodStart)}`;

  return (
    <Link to="/cycle" className="block" aria-label={`Cycle: ${PHASE_LABELS[status.phase]} phase, day ${status.cycleDay}`}>
      <Card className="relative overflow-hidden">
        <span className="absolute inset-y-0 left-0 w-1.5" style={{ background: color }} aria-hidden="true" />
        <div className="flex items-start justify-between gap-3 pl-1">
          <div>
            <p className="text-xs font-semibold tracking-wide uppercase" style={{ color }}>
              {PHASE_LABELS[status.phase]} · Day {status.cycleDay}
            </p>
            <p className="text-lg font-bold">{cue.title}</p>
            <p className="text-sm text-muted">{nextLabel}</p>
          </div>
          <ChevronRight className="mt-1 size-5 shrink-0 text-muted" aria-hidden="true" />
        </div>
        <p className="mt-3 pl-1 text-sm">{cue.training}</p>
        <p className="mt-1 pl-1 text-sm text-muted">{cue.body}</p>
        {lateNote && <p className="mt-2 ml-1 rounded-xl bg-fat/15 p-2.5 text-xs text-fat">{lateNote}</p>}
      </Card>
    </Link>
  );
}
