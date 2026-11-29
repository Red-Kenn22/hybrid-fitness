import { BookOpen, ChevronRight, Dumbbell, Play, Timer, Trash2, Trophy } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useProfile, useStore } from '../../app/StoreProvider';
import { ScreenHeader } from '../../components/AppShell';
import { BottomSheet } from '../../components/BottomSheet';
import { Button, Card, Chip, EmptyState, SectionTitle, Spinner, cx } from '../../components/ui';
import { getExercise, getProgramme, resolveDayExercises, trainingSettings } from '../../data/training';
import { formatUK, relativeDayLabel, todayKey } from '../../engines/dates';
import { formatSets } from '../../engines/overload';
import { formatClock } from '../../engines/timers';
import { useCycles } from '../../hooks/data';
import { useActiveWorkout, useRecentWorkouts } from '../../hooks/training';
import { unlockAudio } from '../../lib/audio';
import type { TrainingLocation, WorkoutLog } from '../../types';
import { ExercisePicker } from './ExercisePicker';
import { IntervalTimerSheet } from './IntervalTimerSheet';
import { ProgrammeSheet } from './ProgrammeSheet';
import { deleteWorkoutAndRecomputeBests, startEmptyWorkout, startProgrammeDay } from './trainingActions';

export default function TrainScreen() {
  const store = useStore();
  const navigate = useNavigate();
  const { profile, saveProfile } = useProfile();
  const cycles = useCycles();
  const active = useActiveWorkout();
  const recent = useRecentWorkouts(15);
  const [params, setParams] = useSearchParams();
  const [programmesOpen, setProgrammesOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [timerOpen, setTimerOpen] = useState(false);
  const [viewing, setViewing] = useState<WorkoutLog | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const settings = trainingSettings(profile);
  const current = profile.activeProgrammes[0];
  const programme = current ? getProgramme(current.programmeId) : undefined;
  const [dayIndex, setDayIndex] = useState<number | null>(null);
  const idx = programme ? (dayIndex ?? current?.nextDayIndex ?? 0) % programme.days.length : 0;
  const nextDay = programme?.days[idx];
  const location: TrainingLocation = current?.location ?? settings.location;

  const doneId = params.get('done');
  const justDone = doneId ? recent?.find((w) => w.id === doneId) : undefined;
  const completed = (recent ?? []).filter((w) => w.status === 'completed');

  const go = (log: WorkoutLog | null) => {
    if (!log) return;
    unlockAudio();
    navigate('/train/session');
  };

  const setLocation = (loc: TrainingLocation) => {
    if (!current) return;
    saveProfile({ ...profile, activeProgrammes: [{ ...current, location: loc }, ...profile.activeProgrammes.slice(1)] });
  };

  return (
    <div className="flex flex-col gap-4">
      <ScreenHeader
        title="Train"
        actions={
          <Button variant="ghost" className="min-h-11 px-3" onClick={() => setTimerOpen(true)} aria-label="Interval timer">
            <Timer className="size-5" aria-hidden="true" />
          </Button>
        }
      />

      {justDone && (
        <Card className="border-accent/50 bg-accent/10">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-bold">Workout saved 💪</p>
              <p className="text-sm text-muted">
                {justDone.name} · {formatClock((justDone.endedAt ?? justDone.startedAt) - justDone.startedAt)} · {justDone.totalVolumeKg.toLocaleString('en-GB')} kg
              </p>
            </div>
            <Button variant="ghost" className="min-h-9 px-2 text-sm" onClick={() => setParams({}, { replace: true })}>
              Dismiss
            </Button>
          </div>
          {justDone.prs.length > 0 && (
            <ul className="mt-2 flex flex-col gap-1 text-sm">
              {justDone.prs.map((p) => (
                <li key={p.exerciseId} className="flex items-center gap-1.5">
                  <Trophy className="size-4 text-fat" aria-hidden="true" />
                  <span>
                    PR: {getExercise(p.exerciseId)?.name} {p.weightKg} kg × {p.reps}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {active === undefined ? (
        <Spinner />
      ) : active ? (
        <Card className="border-accent/60">
          <p className="text-xs font-semibold tracking-wide text-accent uppercase">In progress</p>
          <p className="text-lg font-bold">{active.name}</p>
          <p className="mb-3 text-sm text-muted">Started {new Date(active.startedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</p>
          <Button block onClick={() => go(active)}>
            <Play className="size-4" aria-hidden="true" /> Resume workout
          </Button>
        </Card>
      ) : programme && nextDay ? (
        <Card>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold tracking-wide text-muted uppercase">{programme.name}</p>
              <p className="text-xl font-extrabold">{nextDay.name}</p>
              <p className="text-sm text-muted">{nextDay.focus}</p>
            </div>
            <Button variant="ghost" className="min-h-9 shrink-0 px-2 text-sm" onClick={() => setProgrammesOpen(true)}>
              Change
            </Button>
          </div>
          <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Programme day">
            {programme.days.map((d, i) => (
              <Chip key={d.id} selected={i === idx} className="min-h-9 shrink-0 px-3" onClick={() => setDayIndex(i)}>
                {d.name}
              </Chip>
            ))}
          </div>
          <ul className="mt-3 flex flex-col gap-1 text-sm">
            {(() => {
              const resolved = resolveDayExercises(nextDay.exercises, location);
              return nextDay.exercises.map((rx, i) => {
                const ex = getExercise(resolved[i] ?? rx.exerciseId);
                return (
                  <li key={`${rx.exerciseId}${i}`} className="flex justify-between gap-2">
                    <span className="truncate">{ex?.name}</span>
                    <span className="shrink-0 text-muted tabular-nums">
                      {rx.sets}×{rx.repMin === rx.repMax ? rx.repMin : `${rx.repMin}–${rx.repMax}`}
                      {ex?.mode === 'time' ? 's' : ''}
                    </span>
                  </li>
                );
              });
            })()}
          </ul>
          <div className="mt-3 flex gap-2">
            {(['gym', 'home'] as const).map((loc) => (
              <Chip key={loc} selected={location === loc} className="min-h-9 flex-1" onClick={() => setLocation(loc)}>
                {loc === 'gym' ? 'Gym' : 'Home'}
              </Chip>
            ))}
          </div>
          <Button block className="mt-3" onClick={() => go(startProgrammeDay(store, profile, cycles, programme.id, idx, location))}>
            <Play className="size-4" aria-hidden="true" /> Start {nextDay.name}
          </Button>
        </Card>
      ) : (
        <Card className="text-center">
          <Dumbbell className="mx-auto mb-2 size-8 text-accent" aria-hidden="true" />
          <p className="font-bold">Pick a programme</p>
          <p className="mb-3 text-sm text-muted">3–5 day strength plans or a 20-minute time-crunch. Every exercise has a home swap.</p>
          <Button block onClick={() => setProgrammesOpen(true)}>
            Browse programmes
          </Button>
        </Card>
      )}

      {!active && (
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={() => go(startEmptyWorkout(store, profile, cycles))}>
            <Play className="size-4" aria-hidden="true" /> Empty workout
          </Button>
          <Button variant="secondary" onClick={() => setLibraryOpen(true)}>
            <BookOpen className="size-4" aria-hidden="true" /> Exercises
          </Button>
        </div>
      )}

      <Card className="p-0">
        <div className="px-4 pt-4">
          <SectionTitle>Recent sessions</SectionTitle>
        </div>
        {recent === null ? (
          <Spinner />
        ) : completed.length === 0 ? (
          <EmptyState title="No sessions yet">Finished workouts appear here with your PRs.</EmptyState>
        ) : (
          <ul className="divide-y divide-border/60">
            {completed.map((w) => (
              <li key={w.id}>
                <button type="button" onClick={() => setViewing(w)} className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left hover:bg-surface-2/50">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{w.name}</span>
                    <span className="block text-xs text-muted">
                      {relativeDayLabel(w.date)} · {formatClock((w.endedAt ?? w.startedAt) - w.startedAt)} · {w.totalVolumeKg.toLocaleString('en-GB')} kg
                    </span>
                  </span>
                  {w.prs.length > 0 && (
                    <span className="flex items-center gap-1 text-xs font-semibold text-fat">
                      <Trophy className="size-3.5" aria-hidden="true" /> {w.prs.length}
                    </span>
                  )}
                  <ChevronRight className="size-5 text-muted" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <ProgrammeSheet
        open={programmesOpen}
        activeId={current?.programmeId}
        location={location}
        onClose={() => setProgrammesOpen(false)}
        onChoose={(p, loc) => {
          setDayIndex(null);
          const keep = current?.programmeId === p.id;
          saveProfile({
            ...profile,
            activeProgrammes: [
              keep && current ? { ...current, location: loc } : { programmeId: p.id, startedOn: todayKey(), nextDayIndex: 0, location: loc },
            ],
          });
        }}
      />

      <ExercisePicker open={libraryOpen} mode="browse" location={location} onClose={() => setLibraryOpen(false)} />
      <IntervalTimerSheet open={timerOpen} onClose={() => setTimerOpen(false)} />

      <BottomSheet
        open={viewing !== null}
        onClose={() => {
          setViewing(null);
          setConfirmDelete(false);
        }}
        title={viewing?.name ?? ''}
        footer={
          viewing &&
          (confirmDelete ? (
            <Button
              variant="danger"
              block
              onClick={() => {
                void deleteWorkoutAndRecomputeBests(store, profile, saveProfile, viewing);
                setViewing(null);
                setConfirmDelete(false);
              }}
            >
              Delete this session permanently
            </Button>
          ) : (
            <Button variant="ghost" block onClick={() => setConfirmDelete(true)}>
              <Trash2 className="size-4" aria-hidden="true" /> Delete session
            </Button>
          ))
        }
      >
        {viewing && (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-muted">
              {formatUK(viewing.date)} · {formatClock((viewing.endedAt ?? viewing.startedAt) - viewing.startedAt)} · {viewing.totalVolumeKg.toLocaleString('en-GB')} kg
              {viewing.cyclePhase ? ` · ${viewing.cyclePhase} phase` : ''}
            </p>
            <ul className="flex flex-col gap-2">
              {viewing.exercises.map((e) => {
                const def = getExercise(e.exerciseId);
                const pr = viewing.prs.find((p) => p.exerciseId === e.exerciseId);
                return (
                  <li key={e.key} className={cx('rounded-xl bg-surface-2/50 p-3', pr && 'ring-1 ring-fat/60')}>
                    <p className="flex items-center gap-1.5 font-medium">
                      {def?.name ?? e.exerciseId}
                      {pr && <Trophy className="size-4 text-fat" aria-label="PR" />}
                    </p>
                    <p className="text-sm text-muted">{formatSets(e.sets, def?.mode)}</p>
                  </li>
                );
              })}
            </ul>
            {viewing.finisher && (
              <div className="rounded-xl bg-accent/10 p-3 text-sm">
                <p className="font-semibold text-accent">
                  Finisher · {viewing.finisher.kind.toUpperCase()} {viewing.finisher.minutes} min
                  {viewing.finisher.rounds !== undefined ? ` · ${viewing.finisher.rounds} rounds` : ''}
                </p>
                {viewing.finisher.description && <p className="mt-0.5 text-xs text-muted">{viewing.finisher.description}</p>}
              </div>
            )}
            {viewing.note && <p className="rounded-xl bg-surface-2/50 p-3 text-sm">{viewing.note}</p>}
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
