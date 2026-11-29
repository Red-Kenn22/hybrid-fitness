import { ArrowLeft, ChevronRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import { BottomSheet } from '../../components/BottomSheet';
import { Button, EmptyState, IconButton, Segmented, TextField } from '../../components/ui';
import { mediaUrl, searchExercises, swapOptions } from '../../data/training';
import type { Exercise, TrainingLocation } from '../../types';
import { ExerciseDemo } from './ExerciseDemo';

/**
 * Exercise library sheet. Modes:
 * - browse: look up demos
 * - add / swap: pick an exercise (swap shows the curated alternatives first)
 */
export function ExercisePicker({
  open,
  mode,
  location: initialLocation,
  swapFor,
  onClose,
  onPick,
}: {
  open: boolean;
  mode: 'browse' | 'add' | 'swap';
  location: TrainingLocation;
  swapFor?: string;
  onClose: () => void;
  onPick?: (exercise: Exercise) => void;
}) {
  const [query, setQuery] = useState('');
  const [location, setLocation] = useState<TrainingLocation>(initialLocation);
  const [preview, setPreview] = useState<Exercise | null>(null);

  useEffect(() => {
    if (open) setLocation(initialLocation);
  }, [open, initialLocation]);

  const close = () => {
    setPreview(null);
    setQuery('');
    onClose();
  };

  const suggested = mode === 'swap' && swapFor ? swapOptions(swapFor, location) : [];
  const results = searchExercises(query, location).filter((e) => e.id !== swapFor && !suggested.some((s) => s.id === e.id));
  const title = mode === 'swap' ? 'Swap exercise' : mode === 'add' ? 'Add exercise' : 'Exercise library';

  return (
    <BottomSheet
      open={open}
      onClose={close}
      title={
        preview ? (
          <span className="flex items-center gap-1">
            <IconButton label="Back to list" onClick={() => setPreview(null)} className="-ml-2">
              <ArrowLeft className="size-5" />
            </IconButton>
            <span className="truncate">{preview.name}</span>
          </span>
        ) : (
          title
        )
      }
      footer={
        preview && mode !== 'browse' ? (
          <Button
            block
            onClick={() => {
              onPick?.(preview);
              close();
            }}
          >
            {mode === 'swap' ? 'Swap to this' : 'Add to workout'}
          </Button>
        ) : undefined
      }
    >
      {preview ? (
        <ExerciseDemo key={preview.id} exercise={preview} />
      ) : (
        <div className="flex flex-col gap-3">
          <Segmented
            value={location}
            onChange={setLocation}
            options={[
              { value: 'gym', label: 'Gym' },
              { value: 'home', label: 'Home' },
            ]}
          />
          <TextField label="Search" type="search" value={query} onChange={setQuery} placeholder="e.g. squat, chest, dumbbell" />
          {suggested.length > 0 && !query && (
            <div>
              <p className="mb-2 text-sm font-semibold text-muted">Suggested swaps</p>
              <ExerciseList items={suggested} onOpen={setPreview} />
            </div>
          )}
          <div>
            {suggested.length > 0 && !query && <p className="mb-2 text-sm font-semibold text-muted">All exercises</p>}
            {results.length ? <ExerciseList items={results} onOpen={setPreview} /> : <EmptyState title="No exercises match" />}
          </div>
        </div>
      )}
    </BottomSheet>
  );
}

function ExerciseList({ items, onOpen }: { items: Exercise[]; onOpen: (e: Exercise) => void }) {
  return (
    <ul className="flex flex-col divide-y divide-border/60 overflow-hidden rounded-2xl bg-surface-2/40">
      {items.map((e) => (
        <li key={e.id}>
          <button type="button" onClick={() => onOpen(e)} className="flex min-h-16 w-full items-center gap-3 px-3 py-2 text-left hover:bg-surface-2">
            {e.media ? (
              <img src={mediaUrl(e.media, 1)} alt="" loading="lazy" className="size-12 shrink-0 rounded-lg object-cover" />
            ) : (
              <span className="size-12 shrink-0 rounded-lg bg-surface-2" />
            )}
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{e.name}</span>
              <span className="block truncate text-xs text-muted">{e.muscles.slice(0, 3).join(' · ')}</span>
            </span>
            <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden="true" />
          </button>
        </li>
      ))}
    </ul>
  );
}
