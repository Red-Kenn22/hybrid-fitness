import { ArrowLeftRight, Images } from 'lucide-react';
import { useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useProfile } from '../../../app/StoreProvider';
import { SubScreenHeader } from '../../../components/AppShell';
import { BottomSheet } from '../../../components/BottomSheet';
import { Button, Card, cx, EmptyState, Segmented, Spinner } from '../../../components/ui';
import { addDays, diffDays, formatUK } from '../../../engines/dates';
import { bodySettings, BODY_SITES, fmtSigned, nearestEntry, PHOTO_POSES, SITE_SHORT, weightNear } from '../../../engines/measurements';
import { useLogRange } from '../../../hooks/data';
import { useMeasurements, usePhotoImage, usePhotos } from '../../../hooks/body';
import { blobUrl } from '../../../lib/images';
import type { BodySite, PhotoPose, ProgressPhoto } from '../../../types';
import { PhotoThumb } from './PhotoThumb';

type Mode = 'side' | 'slider';

/** Pick two dates for one pose and compare them side by side or with a wipe slider. */
export default function CompareScreen() {
  const photos = usePhotos();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>('side');
  const [picking, setPicking] = useState<'a' | 'b' | null>(null);

  const requestedPose = PHOTO_POSES.find((p) => p.id === params.get('pose'))?.id;
  const counts = useMemo(() => {
    const c: Record<PhotoPose, number> = { front: 0, side: 0, back: 0 };
    photos?.forEach((p) => (c[p.pose] += 1));
    return c;
  }, [photos]);
  const pose: PhotoPose = requestedPose ?? PHOTO_POSES.find((p) => counts[p.id] > 1)?.id ?? 'front';
  // Oldest → newest for this pose.
  const list = useMemo(
    () => (photos ?? []).filter((p) => p.pose === pose).sort((x, y) => x.date.localeCompare(y.date) || x.takenAt - y.takenAt),
    [photos, pose],
  );

  const byId = (id: string | null) => list.find((p) => p.id === id);
  const after = byId(params.get('b')) ?? list[list.length - 1];
  const rawBefore = byId(params.get('a'));
  const before =
    (rawBefore && rawBefore.id !== after?.id ? rawBefore : undefined) ??
    list.find((p) => p.date !== after?.date) ??
    list.find((p) => p.id !== after?.id);

  const setParam = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v === null) next.delete(k);
      else next.set(k, v);
    }
    setParams(next, { replace: true });
  };

  return (
    <div className="flex flex-col gap-4">
      <SubScreenHeader title="Compare" fallback="/progress/photos" />

      {photos === null ? (
        <Spinner />
      ) : (
        <>
          <Segmented
            value={pose}
            onChange={(p) => setParam({ pose: p, a: null, b: null })}
            options={PHOTO_POSES.map((p) => ({ value: p.id, label: `${p.label}${counts[p.id] ? ` · ${counts[p.id]}` : ''}` }))}
          />

          {list.length < 2 || !before || !after ? (
            <EmptyState icon={<Images className="size-10" />} title="Not enough photos for this pose">
              <p>You need photos from two different days to compare.</p>
              <Button className="mt-3" onClick={() => navigate(`/progress/photos/camera?pose=${pose}`)}>
                Take a {pose} photo
              </Button>
            </EmptyState>
          ) : (
            <>
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                <SlotButton label="Before" photo={before} onClick={() => setPicking('a')} />
                <button
                  type="button"
                  aria-label="Swap before and after"
                  onClick={() => setParam({ a: after.id, b: before.id })}
                  className="inline-flex size-11 items-center justify-center rounded-full bg-surface-2"
                >
                  <ArrowLeftRight className="size-4" aria-hidden="true" />
                </button>
                <SlotButton label="After" photo={after} onClick={() => setPicking('b')} />
              </div>

              <Segmented
                value={mode}
                onChange={setMode}
                options={[
                  { value: 'side', label: 'Side by side' },
                  { value: 'slider', label: 'Slider' },
                ]}
              />

              {mode === 'side' ? <SideBySide before={before} after={after} /> : <WipeSlider before={before} after={after} />}

              <ChangeSummary before={before} after={after} />
            </>
          )}

          {picking && before && after && (
            <BottomSheet open onClose={() => setPicking(null)} title={picking === 'a' ? 'Choose “before” photo' : 'Choose “after” photo'}>
              <div className="grid grid-cols-3 gap-2 pb-2">
                {[...list].reverse().map((p) => {
                  const current = picking === 'a' ? before : after;
                  const other = picking === 'a' ? after : before;
                  return (
                    <PhotoThumb
                      key={p.id}
                      photo={p}
                      label="date"
                      selected={p.id === current.id}
                      onClick={() => {
                        if (p.id === other.id) setParam({ a: after.id, b: before.id });
                        else setParam({ [picking]: p.id, [picking === 'a' ? 'b' : 'a']: other.id });
                        setPicking(null);
                      }}
                    />
                  );
                })}
              </div>
            </BottomSheet>
          )}
        </>
      )}
    </div>
  );
}

function SlotButton({ label, photo, onClick }: { label: string; photo: ProgressPhoto; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex min-h-14 items-center gap-2 rounded-xl bg-surface-2 p-1.5 text-left" aria-label={`${label}: ${formatUK(photo.date)}. Tap to change`}>
      <img src={blobUrl(photo.thumb, photo.id)} alt="" className="h-11 w-8 shrink-0 rounded-md object-cover" />
      <span className="min-w-0">
        <span className="block text-[11px] font-medium text-muted uppercase">{label}</span>
        <span className="block text-sm font-semibold tabular-nums">{formatUK(photo.date)}</span>
      </span>
    </button>
  );
}

function FullImage({ photo, className, style }: { photo: ProgressPhoto; className?: string; style?: CSSProperties }) {
  const image = usePhotoImage(photo.id);
  return (
    <img
      src={image.status === 'ready' ? image.url : blobUrl(photo.thumb, photo.id)}
      alt={`${formatUK(photo.date)}`}
      draggable={false}
      className={cx('size-full object-cover', image.status === 'loading' && 'blur-[2px]', className)}
      style={style}
    />
  );
}

function DateTag({ text, side }: { text: string; side: 'left' | 'right' }) {
  return (
    <span className={cx('absolute bottom-2 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-semibold text-white tabular-nums', side === 'left' ? 'left-2' : 'right-2')}>
      {text}
    </span>
  );
}

function SideBySide({ before, after }: { before: ProgressPhoto; after: ProgressPhoto }) {
  return (
    <div className="-mx-2 grid grid-cols-2 gap-1">
      {[before, after].map((p, i) => (
        <div key={p.id + i} className="relative aspect-[3/4] overflow-hidden rounded-xl bg-surface-2">
          <FullImage photo={p} />
          <DateTag text={formatUK(p.date)} side="left" />
        </div>
      ))}
    </div>
  );
}

function WipeSlider({ before, after }: { before: ProgressPhoto; after: ProgressPhoto }) {
  const [pos, setPos] = useState(50);
  const box = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const fromPointer = (e: PointerEvent) => {
    const r = box.current?.getBoundingClientRect();
    if (!r) return;
    setPos(Math.min(100, Math.max(0, ((e.clientX - r.left) / r.width) * 100)));
  };

  return (
    <div>
      <div
        ref={box}
        className="relative -mx-2 aspect-[3/4] touch-pan-y overflow-hidden rounded-xl bg-surface-2"
        onPointerDown={(e) => {
          dragging.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          fromPointer(e);
        }}
        onPointerMove={(e) => dragging.current && fromPointer(e)}
        onPointerUp={() => (dragging.current = false)}
        onPointerCancel={() => (dragging.current = false)}
      >
        <FullImage photo={after} className="absolute inset-0" />
        <FullImage photo={before} className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }} />
        <div className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-white shadow" style={{ left: `${pos}%` }} aria-hidden="true">
          <span className="absolute top-1/2 left-1/2 flex size-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-black shadow-lg">
            <ArrowLeftRight className="size-4" />
          </span>
        </div>
        <DateTag text={formatUK(before.date)} side="left" />
        <DateTag text={formatUK(after.date)} side="right" />
      </div>
      <label className="sr-only" htmlFor="wipe">
        Reveal before photo
      </label>
      <input id="wipe" type="range" min={0} max={100} value={Math.round(pos)} onChange={(e) => setPos(Number(e.target.value))} className="sr-only" />
      <p className="mt-2 text-center text-xs text-muted">Drag across the photo to wipe between dates</p>
    </div>
  );
}

/** Days apart, weight change (7-day window averages) and tape changes nearest each date. */
function ChangeSummary({ before, after }: { before: ProgressPhoto; after: ProgressPhoto }) {
  const { profile } = useProfile();
  const { sites } = bodySettings(profile);
  const { entries } = useMeasurements();
  // Two small windows (≤14 reads) instead of every day in between.
  const logsA = useLogRange(addDays(before.date, -3), addDays(before.date, 3));
  const logsB = useLogRange(addDays(after.date, -3), addDays(after.date, 3));
  const days = Math.abs(diffDays(before.date, after.date));
  const wA = logsA ? weightNear(logsA, before.date) : null;
  const wB = logsB ? weightNear(logsB, after.date) : null;
  const mA = nearestEntry(entries, before.date);
  const mB = nearestEntry(entries, after.date);
  const siteChanges = BODY_SITES.map((s) => s.id)
    .filter((id): id is BodySite => sites.includes(id) && mA?.values[id] !== undefined && mB?.values[id] !== undefined && mA !== mB)
    .map((id) => ({ id, delta: (mB!.values[id] as number) - (mA!.values[id] as number) }));

  const span = days >= 14 ? `${Math.round(days / 7)} weeks` : `${days} day${days === 1 ? '' : 's'}`;

  return (
    <Card>
      <p className="mb-3 text-sm">
        <span className="font-semibold">{span}</span> <span className="text-muted">between photos</span>
      </p>
      <dl className="grid grid-cols-3 gap-x-3 gap-y-3 text-sm">
        <div>
          <dt className="text-xs text-muted">Weight</dt>
          <dd className="font-semibold tabular-nums">{wA !== null && wB !== null ? `${fmtSigned(wB - wA)} kg` : '—'}</dd>
        </div>
        {siteChanges.map(({ id, delta }) => (
          <div key={id}>
            <dt className="text-xs text-muted">{SITE_SHORT[id]}</dt>
            <dd className="font-semibold tabular-nums">{fmtSigned(delta)} cm</dd>
          </div>
        ))}
      </dl>
      {siteChanges.length === 0 && (
        <p className="mt-3 text-xs text-muted">Log measurements within 10 days of each photo to see tape changes here.</p>
      )}
    </Card>
  );
}
