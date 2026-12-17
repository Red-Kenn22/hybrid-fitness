import { ArrowLeft, Clock, Copy, Dumbbell, Home, Pencil, Plus, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { BottomSheet } from '../../components/BottomSheet';
import { Button, IconButton, Segmented, cx } from '../../components/ui';
import { getExercise, PROGRAMMES, resolveDayExercises } from '../../data/training';
import { blankCustomProgramme, duplicateAsCustom } from '../../engines/workoutImport';
import { newId } from '../../lib/ids';
import type { Exercise, Programme, TrainingLocation } from '../../types';
import { ExerciseDemo } from './ExerciseDemo';
import { ExerciseRow } from './ExerciseRow';
import { ProgrammeBuilderSheet } from './ProgrammeBuilderSheet';

export function ProgrammeSheet({
  open,
  activeId,
  location: initialLocation,
  customProgrammes,
  onClose,
  onChoose,
  onSaveCustom,
  onDeleteCustom,
}: {
  open: boolean;
  activeId?: string;
  location: TrainingLocation;
  customProgrammes: readonly Programme[];
  onClose: () => void;
  onChoose: (programme: Programme, location: TrainingLocation) => void;
  onSaveCustom: (programme: Programme, activate: boolean, location: TrainingLocation) => void;
  onDeleteCustom: (programmeId: string) => void;
}) {
  const [selected, setSelected] = useState<Programme | null>(null);
  const [previewEx, setPreviewEx] = useState<Exercise | null>(null);
  const [location, setLocation] = useState<TrainingLocation>(initialLocation);
  const [builder, setBuilder] = useState<{ initial: Programme; isExisting: boolean } | null>(null);

  useEffect(() => {
    if (open) setLocation(initialLocation);
  }, [open, initialLocation]);

  const close = () => {
    setPreviewEx(null);
    setSelected(null);
    onClose();
  };

  const renderProgrammeCard = (p: Programme) => (
    <li key={p.id}>
      <div
        className={cx(
          'flex items-stretch overflow-hidden rounded-2xl border transition',
          p.id === activeId ? 'border-accent bg-accent/10' : 'border-border bg-surface-2/40',
        )}
      >
        <button type="button" onClick={() => setSelected(p)} className="min-w-0 flex-1 p-4 text-left hover:bg-surface-2/60">
          <div className="flex items-start justify-between gap-2">
            <p className="font-bold">{p.name}</p>
            {p.style && <span className="shrink-0 rounded-full bg-accent/15 px-2 py-0.5 text-[11px] font-semibold text-accent">{p.style}</span>}
          </div>
          <p className="mt-1 text-sm text-muted">{p.summary}</p>
          <p className="mt-2 flex flex-wrap gap-3 text-xs text-muted">
            <span className="flex items-center gap-1">
              <Dumbbell className="size-3.5" aria-hidden="true" /> {p.daysPerWeek} {p.daysPerWeek === 1 ? 'day' : 'days'}/week
            </span>
            <span className="flex items-center gap-1">
              <Clock className="size-3.5" aria-hidden="true" /> ~{p.sessionMinutes} min
            </span>
            <span className="flex items-center gap-1">
              <Home className="size-3.5" aria-hidden="true" /> {p.equipment === 'gym' ? 'Gym (home swaps)' : 'Home or gym'}
            </span>
            {!p.custom && <span className="capitalize">{p.level}</span>}
          </p>
        </button>
        {p.custom && (
          <div className="flex items-center border-l border-border/50 px-1.5">
            <IconButton
              label={`Edit ${p.name}`}
              onClick={() => setBuilder({ initial: p, isExisting: true })}
              className="text-muted hover:text-text"
            >
              <Pencil className="size-4" />
            </IconButton>
          </div>
        )}
      </div>
    </li>
  );

  return (
    <>
      <BottomSheet
        open={open}
        onClose={close}
        title={
          previewEx ? (
            <span className="flex items-center gap-1">
              <IconButton label="Back to programme" onClick={() => setPreviewEx(null)} className="-ml-2">
                <ArrowLeft className="size-5" />
              </IconButton>
              <span className="truncate">{previewEx.name}</span>
            </span>
          ) : selected ? (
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
          selected && !previewEx ? (
            <div className="flex gap-2">
              {selected.custom ? (
                <Button
                  variant="secondary"
                  onClick={() => {
                    const target = selected;
                    setSelected(null);
                    setBuilder({ initial: target, isExisting: true });
                  }}
                >
                  <Pencil className="size-4" aria-hidden="true" /> Edit
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  onClick={() => {
                    const copy = duplicateAsCustom(selected, newId());
                    setSelected(null);
                    setBuilder({ initial: copy, isExisting: false });
                  }}
                >
                  <Copy className="size-4" aria-hidden="true" /> Customise
                </Button>
              )}
              <Button
                className="flex-1"
                onClick={() => {
                  onChoose(selected, location);
                  close();
                }}
              >
                {selected.id === activeId ? 'Keep this programme' : 'Start this programme'}
              </Button>
            </div>
          ) : undefined
        }
      >
        {previewEx ? (
          <ExerciseDemo exercise={previewEx} />
        ) : selected ? (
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
                <div key={d.id} className="flex flex-col gap-2">
                  <div>
                    <p className="font-semibold">{d.name}</p>
                    <p className="text-xs text-muted">{d.focus}</p>
                  </div>
                  <ul className="flex flex-col gap-1.5">
                    {d.exercises.map((rx, i) => {
                      const id = resolved[i] ?? rx.exerciseId;
                      const ex = getExercise(id);
                      if (!ex) return null;
                      return (
                        <li key={`${rx.exerciseId}${i}`}>
                          <ExerciseRow exercise={ex} rx={rx} swapped={id !== rx.exerciseId} onSelect={() => setPreviewEx(ex)} />
                        </li>
                      );
                    })}
                  </ul>
                  {d.finisher && <p className="text-xs text-muted">Finisher: {d.finisher.description}</p>}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <button
              type="button"
              onClick={() => setBuilder({ initial: blankCustomProgramme(newId()), isExisting: false })}
              className="flex items-center gap-3 rounded-2xl border border-dashed border-accent/60 bg-accent/10 p-3.5 text-left transition hover:bg-accent/15 active:scale-[0.99]"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-ink">
                <Plus className="size-5" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5 font-bold">
                  Create custom routine <Sparkles className="size-3.5 text-accent" aria-hidden="true" />
                </span>
                <span className="block text-xs text-muted">Build your own split or import workout screenshots with AI</span>
              </span>
            </button>

            {customProgrammes.length > 0 && (
              <div className="flex flex-col gap-2">
                <p className="text-xs font-semibold tracking-wide text-muted uppercase">My routines</p>
                <ul className="flex flex-col gap-2.5">{customProgrammes.map(renderProgrammeCard)}</ul>
              </div>
            )}

            <div className="flex flex-col gap-2">
              {customProgrammes.length > 0 && <p className="text-xs font-semibold tracking-wide text-muted uppercase">Built-in programmes</p>}
              <ul className="flex flex-col gap-2.5">{PROGRAMMES.map(renderProgrammeCard)}</ul>
            </div>
          </div>
        )}
      </BottomSheet>

      <ProgrammeBuilderSheet
        open={builder !== null}
        initial={builder?.initial ?? null}
        isExisting={builder?.isExisting ?? false}
        location={location}
        onClose={() => setBuilder(null)}
        onSave={(prog, activate) => {
          onSaveCustom(prog, activate, location);
          if (activate) close();
        }}
        onDelete={(id) => {
          onDeleteCustom(id);
          setSelected((cur) => (cur?.id === id ? null : cur));
        }}
      />
    </>
  );
}
