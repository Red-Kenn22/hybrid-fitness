import { RefreshCw, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';

const CHECK_EVERY_MS = 60 * 60 * 1000;

/**
 * Prompt-style updates: when a new version has downloaded, offer a reload instead of
 * reloading on its own (which could interrupt a live run or workout). Offline readiness
 * is announced once.
 */
export function UpdateBanner() {
  const [dismissed, setDismissed] = useState(false);
  const {
    needRefresh: [needRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      // Installed apps can stay open for days; look for new versions now and then.
      if (reg) window.setInterval(() => void reg.update().catch(() => undefined), CHECK_EVERY_MS);
    },
  });

  if (offlineReady && !needRefresh) {
    return (
      <Banner onClose={() => setOfflineReady(false)}>
        <span className="flex-1">Ready to work offline.</span>
      </Banner>
    );
  }
  if (!needRefresh || dismissed) return null;
  return (
    <Banner onClose={() => setDismissed(true)}>
      <span className="flex-1">A new version is ready.</span>
      <button type="button" onClick={() => void updateServiceWorker(true)} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-accent px-3 font-semibold text-accent-ink">
        <RefreshCw className="size-4" aria-hidden="true" /> Update
      </button>
    </Banner>
  );
}

function Banner({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  return (
    <div role="status" className="pt-safe fixed inset-x-0 top-0 z-[60] mx-auto max-w-lg px-3">
      <div className="mt-2 flex items-center gap-2 rounded-xl bg-text px-3 py-2 text-sm font-medium text-bg shadow-lg">
        {children}
        <button type="button" onClick={onClose} aria-label="Dismiss" className="inline-flex size-9 items-center justify-center rounded-full">
          <X className="size-4" />
        </button>
      </div>
    </div>
  );
}
