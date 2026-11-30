import { Download, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { APK_URL, cleanBackupCache, installBackButton, installedBuild, isNative, latestBuild } from './platform';

/**
 * Android app glue: the hardware back button closes sheets / goes back instead of exiting,
 * and a banner offers a newer APK from GitHub Releases (the app bundles its web code, so
 * updates come as a new APK rather than through the service worker).
 */
export function NativeBridge() {
  const navigate = useNavigate();
  const [newer, setNewer] = useState<number | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!isNative) return;
    let cancelled = false;
    let cleanup: (() => void) | undefined;
    void installBackButton(() => {
      if (document.querySelector('[role=dialog]')) {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        return true;
      }
      // Let active screens (e.g. LiveRun) intercept hardware back to pause cleanly.
      const ev = new Event('hybrid:back', { cancelable: true });
      if (!window.dispatchEvent(ev)) return true;
      if ((window.history.state as { idx?: number } | null)?.idx) {
        navigate(-1);
        return true;
      }
      return false;
    }).then((remove) => {
      if (cancelled) remove();
      else cleanup = remove;
    });
    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [navigate]);

  useEffect(() => {
    if (!isNative) return;
    void cleanBackupCache();
    void (async () => {
      const [mine, latest] = await Promise.all([installedBuild(), latestBuild()]);
      if (mine && latest && latest > mine) setNewer(latest);
    })();
  }, []);

  if (!isNative || !newer || dismissed) return null;
  return (
    <div role="status" className="pt-safe fixed inset-x-0 top-0 z-[60] mx-auto max-w-lg px-3">
      <div className="mt-2 flex items-center gap-2 rounded-xl bg-text px-3 py-2 text-sm font-medium text-bg shadow-lg">
        <span className="flex-1">A new version of the app is available.</span>
        <a href={APK_URL} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-accent px-3 font-semibold text-accent-ink">
          <Download className="size-4" aria-hidden="true" /> Get it
        </a>
        <button type="button" onClick={() => setDismissed(true)} aria-label="Dismiss" className="inline-flex size-9 items-center justify-center rounded-full">
          <X className="size-4" />
        </button>
      </div>
    </div>
  );
}
