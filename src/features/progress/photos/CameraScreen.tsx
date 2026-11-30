import { Check, Ghost, ImagePlus, RotateCcw, SwitchCamera, Timer, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useStore } from '../../../app/StoreProvider';
import { Button, cx, IconButton } from '../../../components/ui';
import { todayKey } from '../../../engines/dates';
import { PHOTO_POSES } from '../../../engines/measurements';
import { persist } from '../../../firebase/repositories';
import { usePhotoImage, usePhotos } from '../../../hooks/body';
import { beep, unlockAudio } from '../../../lib/audio';
import { newId } from '../../../lib/ids';
import { processCameraFrame, type ProcessedPhoto } from '../../../lib/images';
import type { PhotoPose } from '../../../types';

type Facing = 'user' | 'environment';
type CamState = 'starting' | 'live' | 'denied' | 'unsupported' | 'error';
const TIMERS = [0, 3, 10] as const;
type TimerSec = (typeof TIMERS)[number];

// Non-critical UI preferences (fine to lose): which camera and timer were used last.
const PREF_KEY = 'hybrid:cameraPrefs';
function readPrefs(): { facing: Facing; timer: TimerSec; ghost: boolean } {
  try {
    const p = JSON.parse(localStorage.getItem(PREF_KEY) ?? '{}') as Partial<{ facing: Facing; timer: TimerSec; ghost: boolean }>;
    return {
      facing: p.facing === 'environment' ? 'environment' : 'user',
      timer: TIMERS.includes(p.timer as TimerSec) ? (p.timer as TimerSec) : 10,
      ghost: p.ghost !== false,
    };
  } catch {
    return { facing: 'user', timer: 10, ghost: true };
  }
}

/**
 * Full-screen progress-photo camera. A faint "ghost" of your last photo in the same pose
 * sits over the viewfinder so distance and framing match between sessions.
 */
export default function CameraScreen() {
  const store = useStore();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const photos = usePhotos();
  const initialPose = (PHOTO_POSES.find((p) => p.id === params.get('pose'))?.id ?? 'front') as PhotoPose;

  const [prefs, setPrefs] = useState(readPrefs);
  const [pose, setPose] = useState<PhotoPose>(initialPose);
  const [cam, setCam] = useState<CamState>('starting');
  const [countdown, setCountdown] = useState<number | null>(null);
  const [shot, setShot] = useState<(ProcessedPhoto & { url: string }) | null>(null);
  const [saved, setSaved] = useState<PhotoPose[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const timerRef = useRef<number | undefined>(undefined);

  const updatePrefs = (patch: Partial<typeof prefs>) =>
    setPrefs((p) => {
      const next = { ...p, ...patch };
      try {
        localStorage.setItem(PREF_KEY, JSON.stringify(next));
      } catch {
        /* storage unavailable — keep in memory */
      }
      return next;
    });

  // Latest earlier photo of this pose → ghost overlay.
  const ghostId = useMemo(() => photos?.find((p) => p.pose === pose)?.id, [photos, pose]);
  const ghost = usePhotoImage(prefs.ghost ? ghostId : undefined);

  // Camera stream lifecycle (restarts when switching front/back).
  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;
    setCam('starting');
    void (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCam('unsupported');
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: prefs.facing }, width: { ideal: 1920 }, height: { ideal: 1920 } },
          audio: false,
        });
        const video = videoRef.current;
        if (cancelled || !video) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        video.srcObject = stream;
        await video.play();
        setCam('live');
      } catch (e) {
        if (cancelled) return;
        const name = e instanceof DOMException ? e.name : '';
        setCam(name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'error');
      }
    })();
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [prefs.facing]);

  useEffect(() => () => window.clearInterval(timerRef.current), []);
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2200);
    return () => window.clearTimeout(t);
  }, [toast]);
  useEffect(() => () => {
    if (shot) URL.revokeObjectURL(shot.url);
  }, [shot]);

  const capture = useCallback(async () => {
    const video = videoRef.current;
    if (!video || video.readyState < 2) return;
    try {
      const p = await processCameraFrame(video, prefs.facing === 'user');
      setShot({ ...p, url: URL.createObjectURL(p.image) });
    } catch {
      setToast('Could not capture — try again');
    }
  }, [prefs.facing]);

  const onShutter = () => {
    unlockAudio();
    if (countdown !== null) {
      // Second tap cancels the timer.
      window.clearInterval(timerRef.current);
      setCountdown(null);
      return;
    }
    if (prefs.timer === 0) {
      void capture();
      return;
    }
    let left: number = prefs.timer;
    setCountdown(left);
    beep(660, 90, 0.2);
    timerRef.current = window.setInterval(() => {
      left -= 1;
      if (left <= 0) {
        window.clearInterval(timerRef.current);
        setCountdown(null);
        beep(1320, 220, 0.3);
        void capture();
      } else {
        setCountdown(left);
        beep(left <= 3 ? 880 : 660, 90, 0.2);
      }
    }, 1000);
  };

  const save = () => {
    if (!shot) return;
    const now = Date.now();
    persist(
      store.photos.save(
        { id: newId(), date: todayKey(), pose, takenAt: now, width: shot.width, height: shot.height, thumb: shot.thumb, source: 'camera', updatedAt: now },
        shot.image,
      ),
    );
    const done = [...new Set([...saved, pose])];
    setSaved(done);
    setShot(null);
    const next = PHOTO_POSES.find((p) => !done.includes(p.id));
    const label = PHOTO_POSES.find((p) => p.id === pose)?.label ?? '';
    if (next) {
      setPose(next.id);
      setToast(`${label} saved — now ${next.label.toLowerCase()}`);
    } else {
      setToast('All three saved');
    }
  };

  const close = () => navigate('/progress/photos', { replace: true });
  const mirror = prefs.facing === 'user';
  const allDone = PHOTO_POSES.every((p) => saved.includes(p.id));

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-black text-white select-none">
      {/* Top bar */}
      <div className="pt-safe flex items-center gap-1 px-2">
        <IconButton label="Close camera" onClick={close} className="text-white hover:bg-white/10">
          <X className="size-6" />
        </IconButton>
        <div className="flex flex-1 justify-center gap-1" role="group" aria-label="Pose">
          {PHOTO_POSES.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={pose === p.id}
              onClick={() => !shot && setPose(p.id)}
              className={cx(
                'inline-flex min-h-11 items-center gap-1 rounded-full px-3 text-sm font-semibold transition',
                pose === p.id ? 'bg-white text-black' : 'text-white/80',
              )}
            >
              {saved.includes(p.id) && <Check className="size-3.5" aria-label="saved" />}
              {p.label}
            </button>
          ))}
        </div>
        <IconButton
          label="Switch camera"
          onClick={() => updatePrefs({ facing: prefs.facing === 'user' ? 'environment' : 'user' })}
          className="text-white hover:bg-white/10"
          disabled={!!shot}
        >
          <SwitchCamera className="size-6" />
        </IconButton>
      </div>

      {/* Viewfinder: a 3:4 frame (same crop as the saved photo). */}
      <div className="flex min-h-0 flex-1 items-center justify-center px-2 py-2">
        <div className="relative aspect-[3/4] max-h-full w-full max-w-[calc((100dvh-15rem)*0.75)] overflow-hidden rounded-2xl bg-zinc-900">
          <video
            ref={videoRef}
            playsInline
            muted
            className={cx('absolute inset-0 size-full object-cover', mirror && '-scale-x-100', shot && 'invisible')}
          />
          {ghost.status === 'ready' && !shot && cam === 'live' && (
            <img src={ghost.url} alt="" aria-hidden="true" className="pointer-events-none absolute inset-0 size-full object-cover opacity-35" />
          )}
          {!shot && cam === 'live' && (
            // Rule-of-thirds guides help keep the body centred.
            <div className="pointer-events-none absolute inset-0" aria-hidden="true">
              <div className="absolute inset-y-0 left-1/2 w-px bg-white/25" />
              <div className="absolute inset-x-0 top-1/3 h-px bg-white/15" />
              <div className="absolute inset-x-0 top-2/3 h-px bg-white/15" />
            </div>
          )}
          {shot && <img src={shot.url} alt="Captured photo preview" className="absolute inset-0 size-full object-cover" />}
          {countdown !== null && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/20" aria-live="assertive">
              <span className="text-8xl font-black tabular-nums drop-shadow-lg">{countdown}</span>
            </div>
          )}
          {cam !== 'live' && !shot && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-sm text-white/80">
              {cam === 'starting' && <p>Starting camera…</p>}
              {cam === 'denied' && <p>Camera access is blocked. Allow it in your browser’s site settings, or add a photo from your gallery instead.</p>}
              {(cam === 'unsupported' || cam === 'error') && <p>The camera isn’t available on this device. You can add photos from your gallery instead.</p>}
              {cam !== 'starting' && (
                <Button variant="secondary" onClick={() => navigate('/progress/photos', { replace: true })}>
                  <ImagePlus className="size-4" aria-hidden="true" /> Back to photos
                </Button>
              )}
            </div>
          )}
          {toast && (
            <p role="status" className="absolute inset-x-0 top-3 mx-auto w-fit rounded-full bg-black/70 px-4 py-2 text-sm font-medium">
              {toast}
            </p>
          )}
        </div>
      </div>

      {/* Controls */}
      <div className="px-6 pt-2" style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 16px)' }}>
        {shot ? (
          <div className="flex gap-3">
            <Button variant="secondary" block className="bg-white/15 text-white" onClick={() => setShot(null)}>
              <RotateCcw className="size-4" aria-hidden="true" /> Retake
            </Button>
            <Button block onClick={save}>
              <Check className="size-5" aria-hidden="true" /> Save {PHOTO_POSES.find((p) => p.id === pose)?.label.toLowerCase()}
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {allDone && (
              <Button block onClick={() => navigate('/progress/photos/compare', { replace: true })}>
                Compare with earlier photos
              </Button>
            )}
            <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => updatePrefs({ timer: TIMERS[(TIMERS.indexOf(prefs.timer) + 1) % TIMERS.length] as TimerSec })}
              className="inline-flex min-h-12 min-w-16 flex-col items-center justify-center rounded-xl text-xs font-medium text-white/90"
              aria-label={`Self-timer: ${prefs.timer ? `${prefs.timer} seconds` : 'off'}`}
            >
              <Timer className="size-6" aria-hidden="true" />
              {prefs.timer ? `${prefs.timer}s` : 'Off'}
            </button>
            <button
              type="button"
              onClick={onShutter}
              disabled={cam !== 'live'}
              aria-label={countdown !== null ? 'Cancel timer' : 'Take photo'}
              className="flex size-20 items-center justify-center rounded-full border-4 border-white transition active:scale-95 disabled:opacity-40"
            >
              <span className={cx('rounded-full bg-white transition-all', countdown !== null ? 'size-8 rounded-md bg-danger' : 'size-16')} />
            </button>
            <button
              type="button"
              onClick={() => updatePrefs({ ghost: !prefs.ghost })}
              disabled={!ghostId}
              aria-pressed={prefs.ghost}
              className={cx(
                'inline-flex min-h-12 min-w-16 flex-col items-center justify-center rounded-xl text-xs font-medium disabled:opacity-30',
                prefs.ghost ? 'text-white' : 'text-white/50',
              )}
              aria-label="Show last photo as a guide"
            >
              <Ghost className="size-6" aria-hidden="true" />
              Guide
            </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
