import { Maximize2, Minimize2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { cx } from './ui';

type LockableOrientation = ScreenOrientation & { lock?: (o: 'landscape') => Promise<void>; unlock?: () => void };

function orientation(): LockableOrientation | null {
  return typeof screen !== 'undefined' && 'orientation' in screen ? (screen.orientation as LockableOrientation) : null;
}

/**
 * Privacy-enhanced YouTube embed. The installed app is locked to portrait (manifest), so
 * while a video is full screen we lock to landscape, the way the YouTube app behaves, and
 * release it on exit. Browsers only allow orientation locks in full screen, and some
 * (iOS Safari) not at all, so every call fails silently.
 */
export function VideoEmbed({ youtubeId, title, autoplay = false }: { youtubeId: string; title: string; autoplay?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);

  useEffect(() => {
    const onChange = () => {
      const el = document.fullscreenElement;
      // Ours (the wrapper) or YouTube's own full-screen button (the iframe inside it).
      const mine = !!el && !!box.current && (el === box.current || box.current.contains(el));
      setFull(mine);
      const o = orientation();
      if (mine) void o?.lock?.('landscape').catch(() => undefined);
      else if (!el) o?.unlock?.();
    };
    document.addEventListener('fullscreenchange', onChange);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      if (box.current && document.fullscreenElement && box.current.contains(document.fullscreenElement)) {
        void document.exitFullscreen().catch(() => undefined);
      }
    };
  }, []);

  const enter = async () => {
    try {
      await box.current?.requestFullscreen({ navigationUI: 'hide' });
    } catch {
      /* full screen refused — the video still plays inline */
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <div ref={box} className={cx('relative overflow-hidden bg-black', full ? 'size-full' : 'aspect-video rounded-2xl')}>
        <iframe
          className="absolute inset-0 size-full"
          src={`https://www.youtube-nocookie.com/embed/${youtubeId}?rel=0&playsinline=1&modestbranding=1${autoplay ? '&autoplay=1' : ''}`}
          title={title}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
        {full && (
          <button
            type="button"
            onClick={() => void document.exitFullscreen().catch(() => undefined)}
            aria-label="Exit full screen"
            className="absolute top-3 right-3 inline-flex size-11 items-center justify-center rounded-full bg-black/60 text-white"
          >
            <Minimize2 className="size-5" aria-hidden="true" />
          </button>
        )}
      </div>
      {typeof document !== 'undefined' && document.fullscreenEnabled && (
        <button
          type="button"
          onClick={() => void enter()}
          className="inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-xl bg-surface-2 px-4 text-sm font-semibold"
        >
          <Maximize2 className="size-4" aria-hidden="true" /> Watch full screen (landscape)
        </button>
      )}
    </div>
  );
}
