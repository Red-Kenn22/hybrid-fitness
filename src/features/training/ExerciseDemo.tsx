import { CirclePlay, ImageOff, WifiOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button, Chip, cx } from '../../components/ui';
import { mediaUrl } from '../../data/training';
import { useOnline } from '../../hooks/data';
import type { Exercise } from '../../types';

const EQUIPMENT_LABEL: Record<Exercise['equipment'], string> = {
  barbell: 'Barbell',
  dumbbell: 'Dumbbells',
  kettlebell: 'Kettlebell',
  machine: 'Machine',
  cable: 'Cable',
  bodyweight: 'Bodyweight',
  band: 'Band',
};

/**
 * Built-in, offline, ad-free demo: start/finish photos from free-exercise-db (public domain)
 * cross-fading in a loop, plus short form cues. Optional YouTube video via youtube-nocookie.
 */
export function ExerciseDemo({ exercise }: { exercise: Exercise }) {
  const [frame, setFrame] = useState<0 | 1>(0);
  const [video, setVideo] = useState(false);
  const online = useOnline();
  const reduceMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    if (!exercise.media || reduceMotion || video) return;
    const id = window.setInterval(() => setFrame((f) => (f === 0 ? 1 : 0)), 1300);
    return () => window.clearInterval(id);
  }, [exercise.media, reduceMotion, video]);

  return (
    <div className="flex flex-col gap-3">
      {video && exercise.youtube ? (
        online ? (
          <div className="relative aspect-video overflow-hidden rounded-2xl bg-black">
            <iframe
              className="absolute inset-0 size-full"
              src={`https://www.youtube-nocookie.com/embed/${exercise.youtube}?rel=0&playsinline=1&modestbranding=1&autoplay=1`}
              title={`${exercise.name} demo video`}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          </div>
        ) : (
          <div className="flex aspect-video flex-col items-center justify-center gap-2 rounded-2xl bg-surface-2 text-sm text-muted">
            <WifiOff className="size-6" aria-hidden="true" /> Videos need a connection — the photos work offline.
          </div>
        )
      ) : exercise.media ? (
        <div className="relative aspect-[3/2] overflow-hidden rounded-2xl bg-surface-2" role="img" aria-label={`${exercise.name}: start and finish positions`}>
          {([0, 1] as const).map((f) => (
            <img
              key={f}
              src={mediaUrl(exercise.media as string, f)}
              alt=""
              loading="lazy"
              decoding="async"
              className={cx(
                'absolute inset-0 size-full object-cover transition-opacity duration-500',
                frame === f ? 'opacity-100' : 'opacity-0',
              )}
            />
          ))}
          <button
            type="button"
            onClick={() => setFrame((f) => (f === 0 ? 1 : 0))}
            className="absolute bottom-2 left-2 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-semibold text-white"
            aria-label={reduceMotion ? 'Show other position' : undefined}
          >
            {frame === 0 ? 'Start' : 'Finish'}
          </button>
        </div>
      ) : (
        <div className="flex aspect-[3/2] flex-col items-center justify-center gap-2 rounded-2xl bg-surface-2 text-sm text-muted">
          <ImageOff className="size-6" aria-hidden="true" /> No photos for this one — follow the cues below.
        </div>
      )}

      {exercise.youtube && (
        <div className="flex gap-2">
          <Chip selected={!video} className="flex-1" onClick={() => setVideo(false)}>
            Photos
          </Chip>
          <Chip selected={video} className="flex-1" onClick={() => setVideo(true)}>
            <CirclePlay className="size-4" aria-hidden="true" /> Video
          </Chip>
        </div>
      )}

      <div className="flex flex-wrap gap-1.5 text-xs">
        <span className="rounded-full bg-surface-2 px-2.5 py-1">{EQUIPMENT_LABEL[exercise.equipment]}</span>
        {exercise.muscles.map((m) => (
          <span key={m} className="rounded-full bg-surface-2 px-2.5 py-1 text-muted">
            {m}
          </span>
        ))}
        {exercise.perSide && <span className="rounded-full bg-surface-2 px-2.5 py-1 text-muted">Per side</span>}
      </div>

      <ol className="flex flex-col gap-2">
        {exercise.cues.map((c, i) => (
          <li key={c} className="flex gap-3 text-sm">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent/15 text-xs font-bold text-accent">{i + 1}</span>
            <span className="pt-0.5">{c}</span>
          </li>
        ))}
      </ol>

      {video && exercise.youtube && (
        <p className="text-xs text-muted">
          Videos play from YouTube in privacy-enhanced mode. The creator’s channel may show adverts.{' '}
          <Button variant="ghost" className="min-h-0 px-0 text-xs underline" onClick={() => setVideo(false)}>
            Back to photos
          </Button>
        </p>
      )}
    </div>
  );
}
