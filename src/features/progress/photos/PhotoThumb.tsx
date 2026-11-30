import { EyeOff } from 'lucide-react';
import { cx } from '../../../components/ui';
import { formatUK } from '../../../engines/dates';
import { PHOTO_POSES } from '../../../engines/measurements';
import { blobUrl } from '../../../lib/images';
import type { ProgressPhoto } from '../../../types';

export const poseLabel = (pose: ProgressPhoto['pose']) => PHOTO_POSES.find((p) => p.id === pose)?.label ?? pose;

/** 3:4 thumbnail. With `blur`, the image is obscured until opened full size. */
export function PhotoThumb({
  photo,
  blur,
  onClick,
  label = 'pose',
  className,
  selected,
}: {
  photo: ProgressPhoto;
  blur?: boolean;
  onClick?: () => void;
  label?: 'pose' | 'date' | 'none';
  className?: string;
  selected?: boolean;
}) {
  const caption = label === 'pose' ? poseLabel(photo.pose) : label === 'date' ? formatUK(photo.date) : null;
  const body = (
    <>
      <img
        src={blobUrl(photo.thumb, photo.id)}
        alt={`${poseLabel(photo.pose)} photo, ${formatUK(photo.date)}`}
        className={cx('size-full object-cover', blur && 'scale-110 blur-xl')}
        draggable={false}
      />
      {blur && (
        <span className="absolute inset-0 flex items-center justify-center text-white/80" aria-hidden="true">
          <EyeOff className="size-5" />
        </span>
      )}
      {caption && (
        <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-2 pt-4 pb-1 text-left text-[11px] font-semibold text-white">
          {caption}
        </span>
      )}
    </>
  );
  const cls = cx(
    'relative block aspect-[3/4] overflow-hidden rounded-xl bg-surface-2',
    selected && 'ring-3 ring-accent',
    className,
  );
  return onClick ? (
    <button type="button" onClick={onClick} className={cx(cls, 'transition active:scale-[0.97]')} aria-pressed={selected}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  );
}
