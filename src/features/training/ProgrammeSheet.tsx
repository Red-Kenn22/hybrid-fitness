import { ArrowLeft, Clock, Dumbbell, Home } from 'lucide-react';
import { useEffect, useState } from 'react';
import { BottomSheet } from '../../components/BottomSheet';
import { Button, IconButton, Segmented, cx } from '../../components/ui';
import { getExercise, PROGRAMMES, resolveDayExercises } from '../../data/training';
import type { Programme, TrainingLocation } from '../../types';

export function ProgrammeSheet({
  open,
  activeId,
  location: initialLocation,
  onClose,
  onChoose,
}: {
  open: boolean;
  activeId?: string;
  location: TrainingLocation;
  onClose: () => void;
  onChoose: (programme: Programme, location: TrainingLocation) => void;
}) {
  const [selected, setSelected] = useState<Programme | null>(null);
  const [location, setLocation] = useState<TrainingLocation>(initialLocation);

  useEffect(() => {
    if (open) setLocation(initialLocation);
  }, [open, initialLocation]);

  const close = () => {
    setSelected(null);
    onClose();
  };

  return (
    <BottomSheet
      open={open}
      onClose={close}
      title={
        selected ? (
          <span className="flex items-center gap-1">
            <IconButton label="Back to programmes" onClick={() => setSelected(null)} className="-ml-2">
              <ArrowLeft className="size-5" />
            </IconButton>
            <span className="truncate">{selected.name}</span>
          </span>
        ) : (
          'Programmes'
        )
      }
      footer={
        selected ? (
          <Button
            block
            onClick={() => {
              onChoose(selected, location);
              close();
            }}
          >
            {selected.id === activeId ? 'Keep this programme' : 'Start this programme'}
          </Button>
        ) : undefined
      }
    >
      {selected ? (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-muted">{selected.summary}</p>
          <Segmented
            value={location}
            onChange={setLocation}
            options={[
              { value: 'gym', label: 'Gym' },
              { value: 'home', label: 'Home (auto-swaps)' },
            ]}
          />
          {selected.days.map((d) => {
            const resolved = resolveDayExercises(d.exercises, location);
            return (
              <div key={d.id} className="rounded-2xl bg-surface-2/50 p-3">
                <p className="font-semibold">{d.name}</p>
                <p className="mb-2 text-xs text-muted">{d.focus}</p>
                <ul className="flex flex-col gap-1 text-sm">
                  {d.exercises.map((rx, i) => {
                    const id = resolved[i] ?? rx.exerciseId;
                    const ex = getExercise(id);
                    return (
                      <li key={`${rx.exerciseId}${i}`} className="flex justify-between gap-2">
                        <span className="truncate">
                          {rx.group && <span className="mr-1 text-xs font-bold text-muted">{rx.group}</span>}
                          {ex?.name}
                          {id !== rx.exerciseId && <span className="text-xs text-accent"> · home swap</span>}
                        </span>
                        <span className="shrink-0 text-muted tabular-nums">
                          {rx.sets}×{rx.repMin === rx.repMax ? rx.repMin : `${rx.repMin}–${rx.repMax}`}
                          {ex?.mode === 'time' ? 's' : ''}
                        </span>
                      </li>
                    );
                  })}
                </ul>
                {d.finisher && <p className="mt-2 text-xs text-muted">Finisher: {d.finisher.description}</p>}
              </div>
            );
          })}
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {PROGRAMMES.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => setSelected(p)}
                className={cx(
                  'w-full rounded-2xl border p-4 text-left transition hover:bg-surface-2/60',
                  p.id === activeId ? 'border-accent bg-accent/10' : 'border-border bg-surface-2/40',
                )}
              >
                <p className="font-bold">{p.name}</p>
                <p className="mt-1 text-sm text-muted">{p.summary}</p>
                <p className="mt-2 flex flex-wrap gap-3 text-xs text-muted">
                  <span className="flex items-center gap-1">
                    <Dumbbell className="size-3.5" aria-hidden="true" /> {p.daysPerWeek} days/week
                  </span>
                  <span className="flex items-center gap-1">
                    <Clock className="size-3.5" aria-hidden="true" /> ~{p.sessionMinutes} min
                  </span>
                  <span className="flex items-center gap-1">
                    <Home className="size-3.5" aria-hidden="true" /> {p.equipment === 'gym' ? 'Gym (home swaps)' : 'Home or gym'}
                  </span>
                  <span className="capitalize">{p.level}</span>
                </p>
              </button>
            </li>
          ))}
        </ul>
      )}
    </BottomSheet>
  );
}
