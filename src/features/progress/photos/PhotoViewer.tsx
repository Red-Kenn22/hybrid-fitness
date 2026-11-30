import { Columns2, Pencil, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../../../app/StoreProvider';
import { Button, Chip, IconButton, TextField } from '../../../components/ui';
import { formatUK, weekdayShort } from '../../../engines/dates';
import { PHOTO_POSES } from '../../../engines/measurements';
import { persist } from '../../../firebase/repositories';
import { usePhotoImage } from '../../../hooks/body';
import { blobUrl, forgetImage } from '../../../lib/images';
import type { PhotoPose, ProgressPhoto } from '../../../types';
import { poseLabel } from './PhotoThumb';

/** Full-screen photo with edit (date / pose), compare-from-here and two-tap delete. */
export function PhotoViewer({ photo, today, onClose }: { photo: ProgressPhoto; today: string; onClose: () => void }) {
  const store = useStore();
  const navigate = useNavigate();
  const image = usePhotoImage(photo.id);
  const [editing, setEditing] = useState(false);
  const [date, setDate] = useState(photo.date);
  const [pose, setPose] = useState<PhotoPose>(photo.pose);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={`${poseLabel(photo.pose)} photo, ${formatUK(photo.date)}`} className="animate-fade fixed inset-0 z-50 flex flex-col bg-black text-white">
      <div className="pt-safe flex items-center gap-2 px-2">
        <IconButton label="Close" onClick={onClose} className="text-white hover:bg-white/10">
          <X className="size-6" />
        </IconButton>
        <p className="flex-1 text-sm">
          <span className="font-semibold">{poseLabel(photo.pose)}</span> · {weekdayShort(photo.date)} {formatUK(photo.date)}
        </p>
        <IconButton label="Edit date or pose" onClick={() => setEditing((e) => !e)} className="text-white hover:bg-white/10">
          <Pencil className="size-5" />
        </IconButton>
      </div>

      <div className="relative min-h-0 flex-1">
        {/* Thumbnail stands in (soft while loading) until the full image arrives. */}
        <img src={image.status === 'ready' ? image.url : blobUrl(photo.thumb, photo.id)} alt="" className={`absolute inset-0 size-full object-contain ${image.status === 'loading' ? 'blur-sm' : ''}`} />
        {image.status === 'missing' && (
          <p className="absolute inset-x-0 bottom-4 text-center text-sm text-white/70">
            {navigator.onLine ? 'Only the preview is saved for this photo.' : 'Full-size photo unavailable offline — showing preview.'}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-3 px-4 pt-3" style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 12px)' }}>
        {editing ? (
          <div className="flex flex-col gap-3 rounded-2xl bg-white/10 p-3 [color-scheme:dark]">
            <TextField label="Date" type="date" max={today} value={date} onChange={(d) => d && setDate(d)} />
            <div className="flex gap-2" role="group" aria-label="Pose">
              {PHOTO_POSES.map((p) => (
                <Chip key={p.id} selected={pose === p.id} onClick={() => setPose(p.id)} className="flex-1">
                  {p.label}
                </Chip>
              ))}
            </div>
            <Button
              onClick={() => {
                persist(store.photos.update({ ...photo, date, pose, updatedAt: Date.now() }));
                setEditing(false);
              }}
            >
              Save changes
            </Button>
          </div>
        ) : (
          <div className="flex gap-2">
            <Button
              variant="secondary"
              block
              className="bg-white/15 text-white"
              onClick={() => {
                onClose();
                navigate(`/progress/photos/compare?pose=${photo.pose}&b=${photo.id}`);
              }}
            >
              <Columns2 className="size-4" aria-hidden="true" /> Compare
            </Button>
            {confirmDelete ? (
              <Button
                variant="danger"
                className="shrink-0 bg-danger text-white"
                onClick={() => {
                  persist(store.photos.remove(photo.id));
                  forgetImage(photo.id);
                  onClose();
                }}
              >
                Delete photo
              </Button>
            ) : (
              <Button variant="secondary" className="shrink-0 bg-white/15 text-white" onClick={() => setConfirmDelete(true)} aria-label="Delete photo">
                <Trash2 className="size-4" aria-hidden="true" />
              </Button>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
