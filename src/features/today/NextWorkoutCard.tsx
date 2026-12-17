import { ChevronRight, Dumbbell, Footprints, Info, Play, PlayCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useProfile } from '../../app/StoreProvider';
import { Card } from '../../components/ui';
import { getRunProgramme, runningSettings, YOGA_PROGRAMME } from '../../data/running';
import { getProgramme } from '../../data/training';
import { interferenceTip } from '../../engines/hybridSchedule';
import { formatDuration, formatKm, totalSec } from '../../engines/running';
import { useActiveWorkout, useRecentWorkouts } from '../../hooks/training';
import { activeRoute } from '../../lib/runs';
import type { WorkoutLog } from '../../types';

export function NextWorkoutCard({ date }: { date: string }) {
  const { profile } = useProfile();
  const active = useActiveWorkout();
  const recent = useRecentWorkouts(8);

  const currentStrength = profile.activeProgrammes[0];
  const strengthProg = currentStrength ? getProgramme(currentStrength.programmeId, profile.customProgrammes) : undefined;
  const nextStrength = strengthProg?.days[(currentStrength?.nextDayIndex ?? 0) % (strengthProg?.days.length || 1)];

  const runPlan = runningSettings(profile).plan;
  const runProg = getRunProgramme(runPlan?.programmeId);
  const nextRun = runProg && runPlan && runPlan.nextIndex < runProg.sessions.length ? runProg.sessions[runPlan.nextIndex] : undefined;

  const yogaPlan = profile.yoga?.plan;
  const nextYoga = yogaPlan && yogaPlan.nextIndex < YOGA_PROGRAMME.sessions.length ? YOGA_PROGRAMME.sessions[yogaPlan.nextIndex] : undefined;

  const doneOnDate = (recent ?? []).filter((w) => w.status === 'completed' && w.date === date);
  const tip = interferenceTip({ date, recent: recent ?? [], nextStrength, nextRun });

  if (active) {
    return (
      <Link to={activeRoute(active)} className="block">
        <Card className="flex items-center gap-3 ring-1 ring-accent/50">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-accent/15 text-accent" aria-hidden="true">
            <Play className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-accent">{active.kind === 'run' ? 'Run in progress' : 'Workout in progress'}</p>
            <p className="truncate font-bold">{active.name}</p>
          </div>
          <ChevronRight className="size-5 text-muted" aria-hidden="true" />
        </Card>
      </Link>
    );
  }

  const hasAnyPlan = Boolean((nextStrength && strengthProg) || (nextRun && runProg) || nextYoga);

  if (!hasAnyPlan && doneOnDate.length === 0) {
    return (
      <Link to="/train" className="block">
        <Card className="flex items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-accent/12 text-accent" aria-hidden="true">
            <Dumbbell className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-muted">Training</p>
            <p className="font-bold">Pick a strength, running or yoga plan</p>
          </div>
          <ChevronRight className="size-5 text-muted" aria-hidden="true" />
        </Card>
      </Link>
    );
  }

  return (
    <Card className="divide-y divide-[color:var(--card-border)] overflow-hidden p-0">
      {doneOnDate.length > 0 && (
        <Link to="/train" className="flex items-center gap-3 px-4 py-3.5 transition hover:bg-surface-2/40">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-accent/15 text-accent" aria-hidden="true">
            <Dumbbell className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-accent">Trained today</p>
            <p className="truncate font-bold">{doneOnDate.map(sessionSummary).join(' + ')}</p>
          </div>
          <ChevronRight className="size-5 text-muted" aria-hidden="true" />
        </Link>
      )}

      {nextStrength && strengthProg && !doneOnDate.some((w) => w.kind === 'strength') && (
        <Link to="/train" className="flex items-center gap-3 px-4 py-3.5 transition hover:bg-surface-2/40">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-accent/12 text-accent" aria-hidden="true">
            <Dumbbell className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium text-muted">Next strength · {strengthProg.name}</p>
            <p className="truncate font-bold">
              {nextStrength.name} <span className="font-normal text-muted">· {nextStrength.focus}</span>
            </p>
          </div>
          <ChevronRight className="size-5 text-muted" aria-hidden="true" />
        </Link>
      )}

      {nextRun && runProg && !doneOnDate.some((w) => w.kind === 'run') && (
        <Link to={`/train/run?session=${nextRun.id}`} className="flex items-center gap-3 px-4 py-3.5 transition hover:bg-surface-2/40">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-accent/12 text-accent" aria-hidden="true">
            <Footprints className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium text-muted">
              Next run · {runProg.name} · wk {nextRun.week}
            </p>
            <p className="truncate font-bold">
              {nextRun.name} <span className="font-normal text-muted">· {formatDuration(totalSec(nextRun.segments))}</span>
            </p>
          </div>
          <ChevronRight className="size-5 text-muted" aria-hidden="true" />
        </Link>
      )}

      {nextYoga && !doneOnDate.some((w) => w.kind === 'yoga') && (
        <Link to="/train?tab=yoga" className="flex items-center gap-3 px-4 py-3.5 transition hover:bg-surface-2/40">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-accent/12 text-accent" aria-hidden="true">
            <PlayCircle className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium text-muted">Next yoga · week {nextYoga.week}</p>
            <p className="truncate font-bold">
              {nextYoga.name} <span className="font-normal text-muted">· {nextYoga.minutes} min</span>
            </p>
          </div>
          <ChevronRight className="size-5 text-muted" aria-hidden="true" />
        </Link>
      )}

      {tip && (
        <p className="flex items-start gap-2 bg-surface-2/45 px-4 py-3 text-xs text-muted">
          <Info className="mt-0.5 size-3.5 shrink-0 text-accent" aria-hidden="true" />
          <span>{tip}</span>
        </p>
      )}
    </Card>
  );
}

/** "Upper A · 4,250 kg", "Easy run · 5.12 km", "Bedtime yoga · 15 min" */
function sessionSummary(w: WorkoutLog): string {
  if (w.kind === 'run' && w.run) return `${w.name}${w.run.distanceM > 0 ? ` · ${formatKm(w.run.distanceM)}` : ''}`;
  if (w.kind === 'yoga' && w.yoga) return `${w.name} · ${w.yoga.minutes} min`;
  return `${w.name} · ${w.totalVolumeKg.toLocaleString('en-GB')} kg`;
}
