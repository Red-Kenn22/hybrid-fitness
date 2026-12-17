import { ChevronRight, Dumbbell } from 'lucide-react';
import { mediaUrl } from '../../data/training';
import type { Exercise, Prescription } from '../../types';

const EQUIP_LABEL: Record<Exercise['equipment'], string> = {
  barbell: 'Barbell',
  dumbbell: 'Dumbbell',
  kettlebell: 'Kettlebell',
  machine: 'Machine',
  cable: 'Cable',
  bodyweight: 'Bodyweight',
  band: 'Band',
};

/**
 * Clean, visual exercise preview row with thumbnail (or equipment icon), equipment tag,
 * set/rep prescription, and optional tap-to-preview cues/demo.
 */
export function ExerciseRow({
  exercise,
  rx,
  swapped,
  onSelect,
}: {
  exercise: Exercise;
  rx: Prescription;
  swapped?: boolean;
  onSelect?: () => void;
}) {
  const reps = rx.repMin === rx.repMax ? `${rx.repMin}` : `${rx.repMin}–${rx.repMax}`;
  const content = (
    <>
      <span className="relative flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-surface-2">
        {exercise.media ? (
          <img
            src={mediaUrl(exercise.media, 0)}
            alt=""
            loading="lazy"
            decoding="async"
            className="size-full object-cover"
          />
        ) : (
          <Dumbbell className="size-5 text-accent" aria-hidden="true" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold leading-snug">
          {rx.group && <span className="mr-1.5 rounded bg-surface-2 px-1 py-0.5 text-[10px] font-bold text-muted">{rx.group}</span>}
          {exercise.name}
        </span>
        <span className="block truncate text-xs text-muted">
          {EQUIP_LABEL[exercise.equipment]}
          {exercise.muscles[0] ? ` · ${exercise.muscles[0]}` : ''}
          {exercise.perSide ? ' · each side' : ''}
          {swapped ? ' · home swap' : ''}
        </span>
      </span>
      <span className="shrink-0 text-right text-xs font-semibold text-muted tabular-nums">
        {rx.sets}×{reps}
        {exercise.mode === 'time' ? 's' : ''}
      </span>
      {onSelect && <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden="true" />}
    </>
  );

  const cls = 'flex min-h-14 w-full items-center gap-3 rounded-2xl border border-[color:var(--card-border)] bg-surface-2/40 px-2.5 py-2 text-left';
  return onSelect ? (
    <button type="button" onClick={onSelect} className={`${cls} transition hover:bg-surface-2/70 active:scale-[0.99]`}>
      {content}
    </button>
  ) : (
    <div className={cls}>{content}</div>
  );
}
