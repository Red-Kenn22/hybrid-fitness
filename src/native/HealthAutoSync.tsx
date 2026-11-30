import { useEffect, useRef } from 'react';
import { useProfile, useStore } from '../app/StoreProvider';
import { useCycles } from '../hooks/data';
import { healthState, syncHealth } from './health';
import { isNative } from './platform';

const EVERY_MS = 30 * 60_000;

/** Android app: quietly syncs Health Connect on open / return when it's been 30+ minutes. */
export function HealthAutoSync() {
  const store = useStore();
  const { profile } = useProfile();
  const cycles = useCycles();
  const ctx = useRef({ profile, cycles });
  ctx.current = { profile, cycles };

  useEffect(() => {
    if (!isNative) return;
    let running = false;
    const maybeSync = () => {
      const s = healthState();
      if (running || document.visibilityState !== 'visible' || !s.connected) return;
      if (s.lastSync && Date.now() - s.lastSync < EVERY_MS) return;
      running = true;
      syncHealth(store, ctx.current)
        .catch((err: unknown) => console.warn('[health] auto-sync failed', err))
        .finally(() => {
          running = false;
        });
    };
    // Give the cycles watcher a moment so imported runs get their phase.
    const t = window.setTimeout(maybeSync, 1500);
    document.addEventListener('visibilitychange', maybeSync);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener('visibilitychange', maybeSync);
    };
  }, [store]);

  return null;
}
