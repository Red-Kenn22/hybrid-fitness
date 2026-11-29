import { ChevronRight, Dumbbell, Play } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useProfile } from '../../app/StoreProvider';
import { Card } from '../../components/ui';
import { getProgramme } from '../../data/training';
import { useActiveWorkout, useRecentWorkouts } from '../../hooks/training';

export function NextWorkoutCard({ date }: { date: string }) {
  const { profile } = useProfile();
  const active = useActiveWorkout();
  const recent = useRecentWorkouts(5);
  const current = profile.activeProgrammes[0];
  const programme = current ? getProgramme(current.programmeId) : undefined;
  const next = programme?.days[(current?.nextDayIndex ?? 0) % (programme?.days.length || 1)];
  const doneOnDate = (recent ?? []).filter((w) => w.status === 'completed' && w.date === date);

  if (active) {
    return (
      <Link to="/train/session" className="block">
        <Card className="flex items-center gap-3 border-accent/60">
          <Play className="size-6 shrink-0 text-accent" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold tracking-wide text-accent uppercase">Workout in progress</p>
            <p className="truncate font-bold">{active.name}</p>
          </div>
          <ChevronRight className="size-5 text-muted" aria-hidden="true" />
        </Card>
      </Link>
    );
  }

  return (
    <Link to="/train" className="block">
      <Card className="flex items-center gap-3">
        <Dumbbell className="size-6 shrink-0 text-accent" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          {doneOnDate.length > 0 ? (
            <>
              <p className="text-xs font-semibold tracking-wide text-muted uppercase">Trained</p>
              <p className="truncate font-bold">
                {doneOnDate.map((w) => w.name).join(' + ')} · {doneOnDate.reduce((t, w) => t + w.totalVolumeKg, 0).toLocaleString('en-GB')} kg
              </p>
            </>
          ) : next && programme ? (
            <>
              <p className="truncate text-xs font-semibold tracking-wide text-muted uppercase">Next workout · {programme.name}</p>
              <p className="truncate font-bold">
                {next.name} <span className="font-normal text-muted">· {next.focus}</span>
              </p>
            </>
          ) : (
            <>
              <p className="text-xs font-semibold tracking-wide text-muted uppercase">Training</p>
              <p className="font-bold">Pick a programme to get started</p>
            </>
          )}
        </div>
        <ChevronRight className="size-5 text-muted" aria-hidden="true" />
      </Card>
    </Link>
  );
}
