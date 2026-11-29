import { useEffect, useState } from 'react';
import { useStore } from '../../../app/StoreProvider';
import { BottomSheet } from '../../../components/BottomSheet';
import { Button, Chip, TextField } from '../../../components/ui';
import { toDateKey } from '../../../engines/dates';
import { PHOTO_POSES } from '../../../engines/measurements';
import { persist } from '../../../firebase/repositories';
import { newId } from '../../../lib/ids';
import { processFile } from '../../../lib/images';
import type { PhotoPose } from '../../../types';

/** Add a photo from the gallery: pick the date (defaults to the file's date) and pose. */
export function UploadSheet({ file, today, onClose }: { file: File; today: string; onClose: () => void }) {
  const store = useStore();
  const [preview] = useState(() => URL.createObjectURL(file));
  const fileDate = file.lastModified ? toDateKey(new Date(file.lastModified)) : today;
  const [date, setDate] = useState(fileDate > today ? today : fileDate);
  const [pose, setPose] = useState<PhotoPose>('front');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => URL.revokeObjectURL(preview), [preview]);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const p = await processFile(file);
      const now = Date.now();
      persist(
        store.photos.save(
          { id: newId(), date, pose, takenAt: now, width: p.width, height: p.height, thumb: p.thumb, source: 'upload', updatedAt: now },
          p.image,
        ),
      );
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not read that image.');
      setBusy(false);
    }
  };

  return (
    <BottomSheet
      open
      onClose={onClose}
      title="Add photo"
      footer={
        <Button block disabled={busy} onClick={() => void save()}>
          {busy ? 'Saving…' : 'Save photo'}
        </Button>
      }
    >
      <div className="flex flex-col gap-3">
        <img src={preview} alt="Selected photo" className="mx-auto aspect-[3/4] w-1/2 rounded-xl bg-surface-2 object-cover" />
        <TextField label="Date taken" type="date" max={today} value={date} onChange={(d) => d && setDate(d)} />
        <div className="flex gap-2" role="group" aria-label="Pose">
          {PHOTO_POSES.map((p) => (
            <Chip key={p.id} selected={pose === p.id} onClick={() => setPose(p.id)} className="flex-1">
              {p.label}
            </Chip>
          ))}
        </div>
        {error && <p className="text-sm text-danger">{error}</p>}
        <p className="text-xs text-muted">Photos are shrunk on your phone and stored privately in your account.</p>
      </div>
    </BottomSheet>
  );
}
