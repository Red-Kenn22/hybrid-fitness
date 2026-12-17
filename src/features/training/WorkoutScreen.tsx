import { ChevronLeft, Flag, Plus, Timer, Trophy } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useProfile, useStore } from '../../app/StoreProvider';
import { BottomSheet } from '../../components/BottomSheet';
import { Button, Card, IconButton, Spinner, TextField } from '../../components/ui';
import { getExercise, getProgramme, trainingSettings } from '../../data/training';
import { incrementFor, suggestNext, type Suggestion } from '../../engines/overload';
import { formatClock } from '../../engines/timers';
import { persist } from '../../firebase/repositories';
import { useActiveWorkout, useNow, useWakeLock } from '../../hooks/training';
import { unlockAudio } from '../../lib/audio';
import { newId } from '../../lib/ids';
import { blankSets, finishSession, touchSession } from '../../lib/workouts';
import type { Exercise, LoggedExercise, WorkoutLog } from '../../types';
import { ExerciseCard, lastSetsFor } from './ExerciseCard';
import { ExerciseDemo } from './ExerciseDemo';
import { ExercisePicker } from './ExercisePicker';
import { IntervalTimerSheet } from './IntervalTimerSheet';
import { RestTimerBar, type RestState } from './RestTimerBar';

const SAVE_DEBOUNCE_MS = 1200;

export default function WorkoutScreen() {
  const active = useActiveWorkout();
  const navigate = useNavigate();

  useEffect(() => {
    if (active === null) navigate('/train', { replace: true });
    else if (active && active.kind === 'run') navigate('/train/run', { replace: true });
  }, [active, navigate]);

  if (!active || active.kind !== 'strength') {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <Spinner />
      </div>
    );
  }
  return <Logger key={active.id} initial={active} />;
}

function Logger({ initial }: { initial: WorkoutLog }) {
  const store = useStore();
  const navigate = useNavigate();
  const { profile, saveProfile } = useProfile();
  const settings = trainingSettings(profile);
  const bests = profile.liftBests ?? {};
  const location = profile.activeProgrammes.find((a) => a.programmeId === initial.programmeId)?.location ?? settings.location;
  const programmeDay = initial.programmeId ? getProgramme(initial.programmeId, profile.customProgrammes)?.days.find((d) => d.id === initial.dayId) : undefined;

  const [log, setLog] = useState<WorkoutLog>(initial);
  const latest = useRef(log);
  const saveTimer = useRef<number | undefined>(undefined);
  const [lastByExercise, setLastByExercise] = useState<Record<string, WorkoutLog | null>>({});
  const [rest, setRest] = useState<RestState | null>(null);
  const [picker, setPicker] = useState<{ mode: 'add' | 'swap'; key?: string } | null>(null);
  const [demo, setDemo] = useState<Exercise | null>(null);
  const [timerOpen, setTimerOpen] = useState(false);
  const [finishOpen, setFinishOpen] = useState(false);
  const [note, setNote] = useState(initial.note ?? '');
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  useWakeLock(true);
  const now = useNow(true, 1000);

  // Debounced autosave so a reload or crash resumes the session.
  const flush = useCallback(() => {
    window.clearTimeout(saveTimer.current);
    saveTimer.current = undefined;
    persist(store.workouts.save(latest.current));
  }, [store]);

  const update = useCallback(
    (fn: (l: WorkoutLog) => WorkoutLog) => {
      const next = touchSession(fn(latest.current));
      latest.current = next;
      setLog(next);
      window.clearTimeout(saveTimer.current);
      saveTimer.current = window.setTimeout(flush, SAVE_DEBOUNCE_MS);
    },
    [flush],
  );

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden' && saveTimer.current !== undefined) flush();
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', flush);
      if (saveTimer.current !== undefined) flush();
    };
  }, [flush]);

  // "Last time" for each exercise: one indexed query per exercise, fetched once.
  const exerciseIds = useMemo(() => [...new Set(log.exercises.map((e) => e.exerciseId))], [log.exercises]);
  useEffect(() => {
    const missing = exerciseIds.filter((id) => !(id in lastByExercise));
    if (!missing.length) return;
    let cancelled = false;
    void Promise.all(missing.map(async (id) => [id, await store.workouts.lastWithExercise(id, log.id)] as const)).then((pairs) => {
      if (!cancelled) setLastByExercise((m) => ({ ...m, ...Object.fromEntries(pairs) }));
    });
    return () => {
      cancelled = true;
    };
  }, [exerciseIds, lastByExercise, store, log.id]);

  const suggestionFor = (ex: LoggedExercise, def: Exercise): Suggestion | null => {
    const last = lastByExercise[ex.exerciseId];
    if (last === undefined) return null;
    const rx = ex.prescription ?? { repMin: 8, repMax: 12 };
    return suggestNext(rx, lastSetsFor(last, ex.exerciseId), incrementFor(def.equipment, settings), {
      mode: def.mode,
      targetRpe: ex.prescription?.rpe,
      weightedBodyweightIncrement: settings.barbellIncrementKg,
    });
  };

  const setExercise = (key: string, next: LoggedExercise) =>
    update((l) => ({ ...l, exercises: l.exercises.map((e) => (e.key === key ? next : e)) }));

  const labels = useMemo(() => {
    const counts = new Map<string, number>();
    return log.exercises.map((e, i) => {
      const g = e.prescription?.group;
      if (!g) return String(i + 1);
      const n = (counts.get(g) ?? 0) + 1;
      counts.set(g, n);
      return `${g}${n}`;
    });
  }, [log.exercises]);

  const preview = useMemo(() => finishSession(log, bests), [log, bests]);
  const setsDone = log.exercises.reduce((t, e) => t + e.sets.filter((s) => s.done && !s.warmup).length, 0);
  const canSave = setsDone > 0 || log.finisher !== undefined;

  const finish = () => {
    window.clearTimeout(saveTimer.current);
    saveTimer.current = undefined;
    const done = finishSession({ ...latest.current, ...(note.trim() ? { note: note.trim() } : {}) }, bests);
    persist(store.workouts.save(done.log));
    const programme = done.log.programmeId ? getProgramme(done.log.programmeId, profile.customProgrammes) : undefined;
    const activeProgrammes = profile.activeProgrammes.map((a) => {
      if (!programme || a.programmeId !== programme.id) return a;
      const idx = programme.days.findIndex((d) => d.id === done.log.dayId);
      return { ...a, nextDayIndex: ((idx >= 0 ? idx : a.nextDayIndex) + 1) % programme.days.length };
    });
    saveProfile({ ...profile, liftBests: done.bests, activeProgrammes });
    navigate(`/train?done=${done.log.id}`, { replace: true });
  };

  const discard = () => {
    window.clearTimeout(saveTimer.current);
    saveTimer.current = undefined;
    persist(store.workouts.remove(log.id));
    navigate('/train', { replace: true });
  };

  return (
    <div className="mx-auto min-h-dvh max-w-lg">
      <header className="pt-safe sticky top-0 z-30 border-b border-border/60 bg-bg/95 backdrop-blur">
        <div className="flex items-center gap-1 px-2 py-2">
          <IconButton label="Back to Train (workout keeps running)" onClick={() => navigate('/train')}>
            <ChevronLeft className="size-6" />
          </IconButton>
          <div className="min-w-0 flex-1">
            <p className="truncate font-bold">{log.name}</p>
            <p className="text-xs text-muted tabular-nums">
              {formatClock(now - log.startedAt)} · {setsDone} sets · {log.totalVolumeKg.toLocaleString('en-GB')} kg
            </p>
          </div>
          <IconButton label="Interval timer" onClick={() => setTimerOpen(true)}>
            <Timer className="size-5" />
          </IconButton>
          <Button className="min-h-10 px-3" onClick={() => setFinishOpen(true)}>
            <Flag className="size-4" aria-hidden="true" /> Finish
          </Button>
        </div>
      </header>

      <main className="flex flex-col gap-3 px-3 pt-3" style={{ paddingBottom: 'calc(10rem + env(safe-area-inset-bottom))' }}>
        {log.exercises.length === 0 && (
          <Card className="text-center">
            <p className="font-semibold">Empty workout</p>
            <p className="text-sm text-muted">Add exercises from the library to start logging.</p>
          </Card>
        )}
        {log.exercises.map((ex, i) => {
          const def = getExercise(ex.exerciseId);
          if (!def) return null;
          return (
            <ExerciseCard
              key={ex.key}
              logged={ex}
              exercise={def}
              label={labels[i] ?? String(i + 1)}
              last={lastByExercise[ex.exerciseId]}
              suggestion={suggestionFor(ex, def)}
              bests={bests}
              onChange={(next) => setExercise(ex.key, next)}
              onSetCompleted={(restSec) => {
                unlockAudio();
                const ms = (restSec ?? settings.defaultRestSec) * 1000;
                if (ms > 0) setRest({ endsAt: Date.now() + ms, totalMs: ms });
              }}
              onDemo={() => setDemo(def)}
              onSwap={() => setPicker({ mode: 'swap', key: ex.key })}
              onRemove={() => update((l) => ({ ...l, exercises: l.exercises.filter((e) => e.key !== ex.key) }))}
            />
          );
        })}

        {(programmeDay?.finisher || log.finisher) && (
          <Card className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold tracking-wide text-accent uppercase">
                Finisher · {(log.finisher?.kind ?? programmeDay?.finisher?.kind ?? 'emom').toUpperCase()}{' '}
                {log.finisher?.minutes ?? programmeDay?.finisher?.minutes} min
                {log.finisher ? ' · logged' : ''}
              </p>
              <p className="text-sm">{log.finisher?.description ?? programmeDay?.finisher?.description}</p>
              {log.finisher?.rounds !== undefined && (
                <p className="mt-1 text-xs font-semibold text-accent">
                  Completed: {log.finisher.rounds} round{log.finisher.rounds === 1 ? '' : 's'}
                </p>
              )}
            </div>
            <Button variant="secondary" onClick={() => setTimerOpen(true)}>
              <Timer className="size-4" aria-hidden="true" /> Timer
            </Button>
          </Card>
        )}

        <Button variant="secondary" block onClick={() => setPicker({ mode: 'add' })}>
          <Plus className="size-5" aria-hidden="true" /> Add exercise
        </Button>
      </main>

      <div
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border/60 bg-bg/95 px-3 pt-2 backdrop-blur"
        style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 10px)' }}
      >
        <div className="mx-auto flex max-w-lg gap-2">
          <Button variant="secondary" className="flex-1" onClick={() => setPicker({ mode: 'add' })}>
            <Plus className="size-4" aria-hidden="true" /> Exercise
          </Button>
          <Button className="flex-1" onClick={() => setFinishOpen(true)}>
            <Flag className="size-4" aria-hidden="true" /> Finish workout
          </Button>
        </div>
      </div>

      {rest && <RestTimerBar rest={rest} onChange={setRest} onDone={() => setRest(null)} />}

      <ExercisePicker
        open={picker !== null}
        mode={picker?.mode ?? 'add'}
        location={location}
        swapFor={picker?.mode === 'swap' ? log.exercises.find((e) => e.key === picker.key)?.exerciseId : undefined}
        onClose={() => setPicker(null)}
        onPick={(ex) => {
          if (picker?.mode === 'swap' && picker.key) {
            update((l) => ({
              ...l,
              exercises: l.exercises.map((e) =>
                e.key === picker.key
                  ? { ...e, exerciseId: ex.id, swappedFrom: e.swappedFrom ?? e.exerciseId, sets: e.sets.map((s) => (s.done ? s : { done: false })) }
                  : e,
              ),
            }));
          } else {
            update((l) => ({
              ...l,
              exercises: [...l.exercises, { key: newId(), exerciseId: ex.id, sets: blankSets(3) }],
            }));
          }
        }}
      />

      <BottomSheet open={demo !== null} onClose={() => setDemo(null)} title={demo?.name ?? ''}>
        {demo && <ExerciseDemo key={demo.id} exercise={demo} />}
      </BottomSheet>

      <IntervalTimerSheet
        open={timerOpen}
        onClose={() => setTimerOpen(false)}
        preset={programmeDay?.finisher ? { mode: programmeDay.finisher.kind, minutes: programmeDay.finisher.minutes, description: programmeDay.finisher.description } : undefined}
        onLogFinisher={(finisher) => update((l) => ({ ...l, finisher }))}
      />

      <BottomSheet
        open={finishOpen}
        onClose={() => {
          setFinishOpen(false);
          setConfirmDiscard(false);
        }}
        title="Finish workout"
        footer={
          <div className="flex flex-col gap-2">
            <Button block disabled={!canSave} onClick={finish}>
              Save workout
            </Button>
            {confirmDiscard ? (
              <Button variant="danger" block onClick={discard}>
                Discard this workout permanently
              </Button>
            ) : (
              <Button variant="ghost" block onClick={() => setConfirmDiscard(true)}>
                Discard workout
              </Button>
            )}
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-3 gap-2 text-center">
            <Stat label="Duration" value={formatClock(now - log.startedAt)} />
            <Stat label="Sets" value={String(setsDone)} />
            <Stat label="Volume" value={`${preview.log.totalVolumeKg.toLocaleString('en-GB')} kg`} />
          </div>
          {log.finisher && (
            <div className="rounded-2xl bg-accent/10 p-3 text-sm">
              <p className="font-semibold text-accent">
                Finisher · {log.finisher.kind.toUpperCase()} {log.finisher.minutes} min
                {log.finisher.rounds !== undefined ? ` · ${log.finisher.rounds} rounds` : ''}
              </p>
              {log.finisher.description && <p className="mt-0.5 text-xs text-muted">{log.finisher.description}</p>}
            </div>
          )}
          {preview.log.prs.length > 0 && (
            <div className="rounded-2xl bg-fat/15 p-3">
              <p className="mb-1 flex items-center gap-1.5 font-semibold text-fat">
                <Trophy className="size-4" aria-hidden="true" /> {preview.log.prs.length} new PR{preview.log.prs.length === 1 ? '' : 's'}
              </p>
              <ul className="text-sm">
                {preview.log.prs.map((p) => (
                  <li key={p.exerciseId}>
                    {getExercise(p.exerciseId)?.name}: {p.weightKg} kg × {p.reps} (e1RM {p.e1rmKg} kg)
                  </li>
                ))}
              </ul>
            </div>
          )}
          {!canSave && <p className="text-sm text-muted">Tick off at least one set or log a finisher to save this workout.</p>}
          <TextField label="Notes (optional)" value={note} onChange={setNote} placeholder="How did it feel?" maxLength={280} />
        </div>
      </BottomSheet>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-surface-2/60 p-3">
      <p className="text-lg font-bold tabular-nums">{value}</p>
      <p className="text-[11px] text-muted">{label}</p>
    </div>
  );
}
