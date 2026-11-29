import { ArrowLeftRight, Check, Info, Plus, Trash2, Trophy } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Card, Chip, IconButton, cx, parseNum } from '../../components/ui';
import { formatDayMonth } from '../../engines/dates';
import { epley1RM, formatSets, type Suggestion } from '../../engines/overload';
import { formatClock } from '../../engines/timers';
import type { Exercise, LiftBest, LoggedExercise, LoggedSet, WorkoutLog } from '../../types';

export function lastSetsFor(last: WorkoutLog | null | undefined, exerciseId: string): LoggedSet[] {
  return last?.exercises.find((e) => e.exerciseId === exerciseId)?.sets ?? [];
}

/** Compact numeric cell that keeps raw text while typing. */
function SetInput({
  value,
  placeholder,
  onCommit,
  label,
  decimal,
  disabled,
}: {
  value: number | undefined;
  placeholder?: string;
  onCommit: (v: number | undefined) => void;
  label: string;
  decimal: boolean;
  disabled?: boolean;
}) {
  const [text, setText] = useState(value === undefined ? '' : String(value));
  useEffect(() => {
    setText((t) => (parseNum(t) === value ? t : value === undefined ? '' : String(value)));
  }, [value]);
  return (
    <input
      aria-label={label}
      inputMode={decimal ? 'decimal' : 'numeric'}
      enterKeyHint="done"
      autoComplete="off"
      disabled={disabled}
      value={text}
      placeholder={placeholder}
      onChange={(e) => {
        setText(e.target.value);
        onCommit(parseNum(e.target.value));
      }}
      onFocus={(e) => e.target.select()}
      className="h-11 w-full min-w-0 rounded-lg bg-surface-2 text-center font-semibold tabular-nums outline-none placeholder:font-normal placeholder:text-muted/60 focus:ring-2 focus:ring-accent disabled:opacity-60"
    />
  );
}

export function ExerciseCard({
  logged,
  exercise,
  label,
  last,
  suggestion,
  bests,
  onChange,
  onSetCompleted,
  onDemo,
  onSwap,
  onRemove,
}: {
  logged: LoggedExercise;
  exercise: Exercise;
  /** e.g. "A1" for supersets, or the position number. */
  label: string;
  last: WorkoutLog | null | undefined;
  suggestion: Suggestion | null;
  bests: Readonly<Record<string, LiftBest>>;
  onChange: (next: LoggedExercise) => void;
  onSetCompleted: (restSec: number | undefined) => void;
  onDemo: () => void;
  onSwap: () => void;
  onRemove: () => void;
}) {
  const [confirmRemove, setConfirmRemove] = useState(false);
  useEffect(() => {
    if (!confirmRemove) return;
    const id = window.setTimeout(() => setConfirmRemove(false), 4000);
    return () => window.clearTimeout(id);
  }, [confirmRemove]);

  const rx = logged.prescription;
  const isTime = exercise.mode === 'time';
  const prevSets = lastSetsFor(last, logged.exerciseId).filter((s) => !s.warmup);
  const best = bests[logged.exerciseId];
  const weightPlaceholder = suggestion?.weightKg !== undefined ? String(suggestion.weightKg) : exercise.equipment === 'bodyweight' ? '+kg' : 'kg';
  const repsPlaceholder = suggestion ? String(suggestion.targetReps) : rx ? String(rx.repMin) : isTime ? 'sec' : 'reps';

  const setAt = (i: number, patch: Partial<LoggedSet>) =>
    onChange({ ...logged, sets: logged.sets.map((s, idx) => (idx === i ? { ...s, ...patch } : s)) });

  const toggleDone = (i: number) => {
    const s = logged.sets[i];
    if (!s) return;
    if (s.done) {
      setAt(i, { done: false });
      return;
    }
    const patch: Partial<LoggedSet> = { done: true };
    if (s.weightKg === undefined && suggestion?.weightKg !== undefined) patch.weightKg = suggestion.weightKg;
    if (s.reps === undefined) patch.reps = parseNum(repsPlaceholder) ?? undefined;
    setAt(i, patch);
    if (!s.warmup) onSetCompleted(rx?.restSec);
  };

  const lastDoneWorking = [...logged.sets].map((s, i) => ({ s, i })).reverse().find(({ s }) => s.done && !s.warmup);
  const allWorkingDone = logged.sets.filter((s) => !s.warmup).every((s) => s.done) && lastDoneWorking !== undefined;

  return (
    <Card className="p-0">
      <div className="flex items-start gap-2 px-4 pt-3">
        <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-xs font-bold">{label}</span>
        <button type="button" onClick={onDemo} className="min-w-0 flex-1 text-left">
          <span className="block leading-tight font-bold">{exercise.name}</span>
          <span className="block text-xs text-muted">
            {rx ? `${rx.sets} × ${rx.repMin === rx.repMax ? rx.repMin : `${rx.repMin}–${rx.repMax}`}${isTime ? ' s' : ''}${exercise.perSide ? ' per side' : ''} · rest ${formatClock(rx.restSec * 1000)}${rx.rpe ? ` · RPE ${rx.rpe}` : ''}` : 'Free sets'}
            {logged.swappedFrom ? ' · swapped' : ''}
          </span>
        </button>
        <div className="-mt-1 -mr-2 flex">
          <IconButton label={`How to do ${exercise.name}`} onClick={onDemo}>
            <Info className="size-5 text-muted" />
          </IconButton>
          <IconButton label={`Swap ${exercise.name}`} onClick={onSwap}>
            <ArrowLeftRight className="size-5 text-muted" />
          </IconButton>
          <IconButton
            label={confirmRemove ? `Confirm remove ${exercise.name}` : `Remove ${exercise.name}`}
            onClick={() => (confirmRemove ? onRemove() : setConfirmRemove(true))}
            className={confirmRemove ? 'bg-danger/15' : ''}
          >
            <Trash2 className={cx('size-5', confirmRemove ? 'text-danger' : 'text-muted')} />
          </IconButton>
        </div>
      </div>

      <div className="px-4 pt-1 pb-2 text-xs">
        {last === undefined ? (
          <span className="text-muted">Loading last session…</span>
        ) : prevSets.length ? (
          <span className="text-muted">
            Last time ({formatDayMonth(last?.date ?? '')}): <span className="font-semibold text-text">{formatSets(prevSets, exercise.mode)}</span>
          </span>
        ) : (
          <span className="text-muted">First time logging this one</span>
        )}
        {suggestion && suggestion.kind !== 'none' && (
          <span className={cx('mt-1 block font-semibold', suggestion.kind === 'increase' ? 'text-accent' : 'text-text')}>
            {suggestion.kind === 'increase' ? '↑ ' : suggestion.kind === 'decrease' ? '↓ ' : '→ '}
            {suggestion.label}
          </span>
        )}
      </div>

      <div className="grid grid-cols-[2.25rem_minmax(0,1fr)_4.5rem_4rem_2.75rem] items-center gap-x-2 gap-y-1.5 px-3 pb-2 text-center">
        <span className="text-[11px] font-semibold text-muted">SET</span>
        <span className="text-[11px] font-semibold text-muted">PREV</span>
        <span className="text-[11px] font-semibold text-muted">{exercise.equipment === 'dumbbell' ? 'KG (EA)' : 'KG'}</span>
        <span className="text-[11px] font-semibold text-muted">{isTime ? 'SEC' : 'REPS'}</span>
        <span />
        {logged.sets.map((s, i) => {
          const workingIndex = logged.sets.slice(0, i + 1).filter((x) => !x.warmup).length;
          const prev = s.warmup ? undefined : prevSets[workingIndex - 1];
          const e1rm = s.done && !s.warmup ? epley1RM(s.weightKg ?? 0, s.reps ?? 0) : 0;
          const pr = e1rm > 0 && best !== undefined && e1rm > best.e1rmKg + 0.05;
          return (
            <div key={i} className="contents">
              <button
                type="button"
                onClick={() => setAt(i, { warmup: !s.warmup })}
                aria-label={`Set ${i + 1}${s.warmup ? ', warm-up' : ''}. Tap to toggle warm-up`}
                className={cx(
                  'flex h-11 items-center justify-center rounded-lg text-sm font-bold',
                  pr ? 'bg-fat/20 text-fat' : s.warmup ? 'text-fat' : 'text-muted',
                )}
              >
                {pr ? <Trophy className="size-4" aria-label="PR" /> : s.warmup ? 'W' : workingIndex}
              </button>
              <span className="truncate text-xs text-muted tabular-nums">
                {prev ? `${(prev.weightKg ?? 0) > 0 ? `${prev.weightKg}×` : ''}${prev.reps}` : '—'}
              </span>
              <SetInput
                label={`Set ${i + 1} weight in kg`}
                value={s.weightKg}
                placeholder={weightPlaceholder}
                decimal
                onCommit={(v) => setAt(i, v === undefined ? { weightKg: undefined } : { weightKg: v })}
              />
              <SetInput
                label={`Set ${i + 1} ${isTime ? 'seconds' : 'reps'}`}
                value={s.reps}
                placeholder={repsPlaceholder}
                decimal={false}
                onCommit={(v) => setAt(i, v === undefined ? { reps: undefined } : { reps: Math.round(v) })}
              />
              <button
                type="button"
                role="checkbox"
                aria-checked={s.done}
                aria-label={`Mark set ${i + 1} done`}
                onClick={() => toggleDone(i)}
                className={cx(
                  'flex size-11 items-center justify-center rounded-lg border-2 transition active:scale-95',
                  s.done ? 'border-accent bg-accent text-accent-ink' : 'border-border text-muted',
                )}
              >
                <Check className="size-5" strokeWidth={3} aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>

      {allWorkingDone && lastDoneWorking && !isTime && (
        <div className="flex items-center gap-1.5 overflow-x-auto px-3 pb-2">
          <span className="shrink-0 pr-1 text-xs text-muted">Last set RPE</span>
          {[6, 7, 8, 9, 10].map((r) => (
            <Chip
              key={r}
              selected={lastDoneWorking.s.rpe === r}
              className="min-h-9 min-w-9 px-2.5"
              onClick={() => setAt(lastDoneWorking.i, lastDoneWorking.s.rpe === r ? { rpe: undefined } : { rpe: r })}
            >
              {r}
            </Chip>
          ))}
        </div>
      )}

      <div className="flex border-t border-border/60">
        <button
          type="button"
          onClick={() => {
            const lastSet = logged.sets[logged.sets.length - 1];
            const next: LoggedSet = { done: false };
            if (lastSet?.weightKg !== undefined) next.weightKg = lastSet.weightKg;
            onChange({ ...logged, sets: [...logged.sets, next] });
          }}
          className="flex min-h-11 flex-1 items-center justify-center gap-1.5 text-sm font-semibold text-accent"
        >
          <Plus className="size-4" aria-hidden="true" /> Add set
        </button>
        {logged.sets.length > 1 && (
          <button
            type="button"
            onClick={() => onChange({ ...logged, sets: logged.sets.slice(0, -1) })}
            className="flex min-h-11 items-center justify-center px-4 text-sm text-muted"
          >
            Remove set
          </button>
        )}
      </div>
    </Card>
  );
}
