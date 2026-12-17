import { BookOpen, ChevronRight, Dumbbell, Flame, Play, Trash2, Trophy } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useProfile, useStore } from '../../app/StoreProvider';
import { BottomSheet } from '../../components/BottomSheet';
import { Button, Card, Chip, EmptyState, SectionTitle, Spinner, cx } from '../../components/ui';
import { CORE_ABS_PROGRAMME_ID, getExercise, getProgramme, resolveDayExercises, trainingSettings } from '../../data/training';
import { formatUK, relativeDayLabel, todayKey } from '../../engines/dates';
import { formatSets } from '../../engines/overload';
import { formatClock } from '../../engines/timers';
import { useCycles } from '../../hooks/data';
import { useRecentWorkouts } from '../../hooks/training';
import { unlockAudio } from '../../lib/audio';
import type { Exercise, TrainingLocation, WorkoutLog } from '../../types';
import { ExerciseDemo } from './ExerciseDemo';
import { ExercisePicker } from './ExercisePicker';
import { ExerciseRow } from './ExerciseRow';
import { ProgrammeSheet } from './ProgrammeSheet';
import { deleteWorkoutAndRecomputeBests, startEmptyWorkout, startProgrammeDay } from './trainingActions';

/** Strength tab of Train: programme card, empty workout, exercise library and history. */
export function StrengthSection({ active }: { active: WorkoutLog | null | undefined }) {
  const store = useStore();
  const navigate = useNavigate();
  const { profile, saveProfile } = useProfile();
  const cycles = useCycles();
  const recent = useRecentWorkouts(40);
  const [params, setParams] = useSearchParams();
  const [programmesOpen, setProgrammesOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [previewEx, setPreviewEx] = useState<Exercise | null>(null);
  const [absPreviewIdx, setAbsPreviewIdx] = useState<number | null>(null);
  const [viewing, setViewing] = useState<WorkoutLog | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const settings = trainingSettings(profile);
  const customProgrammes = profile.customProgrammes ?? [];
  const current = profile.activeProgrammes[0];
  const programme = current ? getProgramme(current.programmeId, customProgrammes) : undefined;
  const coreAbs = getProgramme(CORE_ABS_PROGRAMME_ID);
  const absPreviewDay = absPreviewIdx !== null ? coreAbs?.days[absPreviewIdx] : undefined;
  const [dayIndex, setDayIndex] = useState<number | null>(null);
  const idx = programme ? (dayIndex ?? current?.nextDayIndex ?? 0) % programme.days.length : 0;
  const nextDay = programme?.days[idx];
  const location: TrainingLocation = current?.location ?? settings.location;

  const doneId = params.get('done');
  const justDone = doneId ? recent?.find((w) => w.id === doneId && w.kind === 'strength') : undefined;
  const completed = (recent ?? []).filter((w) => w.status === 'completed' && w.kind === 'strength');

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
      ) : active ? null : programme && nextDay ? (
        <Card className="p-5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-muted">{programme.name}</p>
              <p className="text-xl font-bold tracking-[-0.02em]">{nextDay.name}</p>
              <p className="text-sm text-muted">{nextDay.focus}</p>
            </div>
            <Button variant="ghost" className="min-h-9 shrink-0 px-2.5 text-sm" onClick={() => setProgrammesOpen(true)}>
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
          <ul className="mt-3 flex flex-col gap-2">
            {(() => {
              const resolved = resolveDayExercises(nextDay.exercises, location);
              return nextDay.exercises.map((rx, i) => {
                const id = resolved[i] ?? rx.exerciseId;
                const ex = getExercise(id);
                if (!ex) return null;
                return (
                  <li key={`${rx.exerciseId}${i}`}>
                    <ExerciseRow exercise={ex} rx={rx} swapped={id !== rx.exerciseId} onSelect={() => setPreviewEx(ex)} />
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
          <Button block className="mt-3.5" onClick={() => go(startProgrammeDay(store, profile, cycles, programme.id, idx, location))}>
            <Play className="size-4" aria-hidden="true" /> Start {nextDay.name}
          </Button>
        </Card>
      ) : (
        <Card className="p-5 text-center">
          <span className="mx-auto mb-3 flex size-14 items-center justify-center rounded-2xl bg-accent/12 text-accent" aria-hidden="true">
            <Dumbbell className="size-7" />
          </span>
          <p className="font-bold">Pick a programme</p>
          <p className="mt-1 mb-4 text-sm text-muted">Dumbbell &amp; machine sculpt plans, balanced foundations, barbell strength or 20-minute workouts. Every exercise has a home swap.</p>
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

      {!active && coreAbs && programme?.id !== CORE_ABS_PROGRAMME_ID && (
        <Card className="flex flex-col gap-2.5">
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-accent/12 text-accent" aria-hidden="true">
              <Flame className="size-4" />
            </span>
            <p className="font-bold">Quick 10-min Abs</p>
            <span className="ml-auto rounded-full bg-accent/15 px-2.5 py-0.5 text-[11px] font-semibold text-accent">Add-on</span>
          </div>
          <p className="text-xs text-muted">Run solo or tack onto any workout without losing your place in your main programme.</p>
          <div className="grid grid-cols-2 gap-2">
            {coreAbs.days.map((d, i) => (
              <button
                key={d.id}
                type="button"
                onClick={() => setAbsPreviewIdx(i)}
                className="flex flex-col items-start gap-0.5 rounded-2xl border border-[color:var(--card-border)] bg-surface-2/45 p-3 text-left transition hover:bg-surface-2/80 active:scale-[0.99]"
              >
                <span className="text-sm font-semibold leading-snug">{d.name}</span>
                <span className="text-[11px] text-muted">{d.exercises.length} moves · 10 min</span>
              </button>
            ))}
          </div>
        </Card>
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
        customProgrammes={customProgrammes}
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
        onSaveCustom={(p, activate, loc) => {
          const exists = customProgrammes.some((c) => c.id === p.id);
          const nextCustom = exists ? customProgrammes.map((c) => (c.id === p.id ? p : c)) : [p, ...customProgrammes];
          const nextActive = activate
            ? [{ programmeId: p.id, startedOn: todayKey(), nextDayIndex: 0, location: loc }]
            : profile.activeProgrammes.map((a) =>
                a.programmeId === p.id ? { ...a, nextDayIndex: a.nextDayIndex % p.days.length } : a,
              );
          if (activate) setDayIndex(null);
          saveProfile({ ...profile, customProgrammes: nextCustom, activeProgrammes: nextActive });
        }}
        onDeleteCustom={(id) => {
          const nextCustom = customProgrammes.filter((c) => c.id !== id);
          const nextActive = profile.activeProgrammes.filter((a) => a.programmeId !== id);
          setDayIndex(null);
          saveProfile({ ...profile, customProgrammes: nextCustom, activeProgrammes: nextActive });
        }}
      />

      <ExercisePicker open={libraryOpen} mode="browse" location={location} onClose={() => setLibraryOpen(false)} />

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

      <BottomSheet
        open={absPreviewDay !== undefined}
        onClose={() => setAbsPreviewIdx(null)}
        title={absPreviewDay?.name ?? ''}
        footer={
          absPreviewDay && absPreviewIdx !== null ? (
            <Button
              block
              onClick={() => {
                const startIdx = absPreviewIdx;
                setAbsPreviewIdx(null);
                go(startProgrammeDay(store, profile, cycles, CORE_ABS_PROGRAMME_ID, startIdx, location));
              }}
            >
              <Play className="size-4" aria-hidden="true" /> Start 10-min session
            </Button>
          ) : undefined
        }
      >
        {absPreviewDay && (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-muted">{absPreviewDay.finisher?.description ?? absPreviewDay.focus}</p>
            <ul className="flex flex-col gap-1.5">
              {absPreviewDay.exercises.map((rx, i) => {
                const ex = getExercise(rx.exerciseId);
                if (!ex) return null;
                return (
                  <li key={`${rx.exerciseId}${i}`}>
                    <ExerciseRow exercise={ex} rx={rx} onSelect={() => setPreviewEx(ex)} />
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </BottomSheet>

      <BottomSheet open={previewEx !== null} onClose={() => setPreviewEx(null)} title={previewEx?.name ?? ''}>
        {previewEx && <ExerciseDemo exercise={previewEx} />}
      </BottomSheet>
    </div>
  );
}
