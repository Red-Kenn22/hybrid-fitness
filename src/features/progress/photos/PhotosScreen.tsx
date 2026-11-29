import { Camera, Columns2, ImagePlus, Images } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSelectedDate } from '../../../app/DateProvider';
import { useProfile } from '../../../app/StoreProvider';
import { SubScreenHeader } from '../../../components/AppShell';
import { Button, EmptyState, IconButton, Segmented, Spinner } from '../../../components/ui';
import { formatUK, weekdayShort } from '../../../engines/dates';
import { bodySettings, canCompare, PHOTO_POSES } from '../../../engines/measurements';
import { usePhotos } from '../../../hooks/body';
import type { PhotoPose, ProgressPhoto } from '../../../types';
import { PhotoThumb } from './PhotoThumb';
import { PhotoViewer } from './PhotoViewer';
import { UploadSheet } from './UploadSheet';

type Filter = 'all' | PhotoPose;
const POSE_ORDER: Record<PhotoPose, number> = { front: 0, side: 1, back: 2 };

export default function PhotosScreen() {
  const { today } = useSelectedDate();
  const { profile } = useProfile();
  const { blurPhotos } = bodySettings(profile);
  const photos = usePhotos();
  const navigate = useNavigate();
  const fileInput = useRef<HTMLInputElement>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [viewing, setViewing] = useState<string | null>(null);
  const [upload, setUpload] = useState<File | null>(null);

  const groups = useMemo(() => {
    const list = (photos ?? []).filter((p) => filter === 'all' || p.pose === filter);
    const byDate = new Map<string, ProgressPhoto[]>();
    for (const p of list) byDate.set(p.date, [...(byDate.get(p.date) ?? []), p]);
    return [...byDate.entries()]
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([date, ps]) => ({ date, photos: ps.sort((a, b) => POSE_ORDER[a.pose] - POSE_ORDER[b.pose] || a.takenAt - b.takenAt) }));
  }, [photos, filter]);

  const viewingPhoto = photos?.find((p) => p.id === viewing);

  return (
    <div className="flex flex-col gap-4">
      <SubScreenHeader
        title="Progress photos"
        fallback="/progress"
        actions={
          <IconButton label="Add from gallery" onClick={() => fileInput.current?.click()}>
            <ImagePlus className="size-5" />
          </IconButton>
        }
      />
      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) setUpload(f);
          e.target.value = '';
        }}
      />

      <div className="grid grid-cols-2 gap-2">
        <Button onClick={() => navigate('/progress/photos/camera')}>
          <Camera className="size-5" aria-hidden="true" /> Take photos
        </Button>
        <Button variant="secondary" disabled={!photos || !canCompare(photos)} onClick={() => navigate('/progress/photos/compare')}>
          <Columns2 className="size-5" aria-hidden="true" /> Compare
        </Button>
      </div>

      {photos === null ? (
        <Spinner />
      ) : photos.length === 0 ? (
        <EmptyState icon={<Images className="size-10" />} title="No progress photos yet">
          <p>Take front, side and back photos every 2–4 weeks: same spot, same light, same time of day.</p>
          <p className="mt-2">Photos stay private to your account and you can compare any two dates side by side.</p>
        </EmptyState>
      ) : (
        <>
          <Segmented
            value={filter}
            onChange={setFilter}
            options={[{ value: 'all' as Filter, label: 'All' }, ...PHOTO_POSES.map((p) => ({ value: p.id as Filter, label: p.label }))]}
          />
          {groups.map((g) => (
            <section key={g.date} aria-label={formatUK(g.date)}>
              <h2 className="mb-2 text-sm">
                <span className="font-semibold">{weekdayShort(g.date)}</span> <span className="text-muted tabular-nums">{formatUK(g.date)}</span>
              </h2>
              <div className="grid grid-cols-3 gap-2">
                {g.photos.map((p) => (
                  <PhotoThumb key={p.id} photo={p} blur={blurPhotos} onClick={() => setViewing(p.id)} />
                ))}
              </div>
            </section>
          ))}
        </>
      )}

      {viewingPhoto && <PhotoViewer photo={viewingPhoto} today={today} onClose={() => setViewing(null)} />}
      {upload && <UploadSheet file={upload} today={today} onClose={() => setUpload(null)} />}
    </div>
  );
}
