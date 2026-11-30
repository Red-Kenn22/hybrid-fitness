import { useEffect, useRef, useState } from 'react';
import type { Fix } from '../engines/running';
import { isNative } from '../native/platform';

export type GpsState = 'off' | 'waiting' | 'ok' | 'weak' | 'denied' | 'unsupported' | 'error';

export interface GpsStatus {
  state: GpsState;
  accuracy?: number;
  lastFixAt?: number;
}

export interface BackgroundOptions {
  /** Notification shown while tracking in the background (Android app only). */
  title: string;
  message: string;
  /** Only replay logged fixes recorded at or after this epoch ms (preserves crash recovery). */
  sinceMs?: number;
}

/**
 * Watch the phone's position while `enabled`. Every fix goes to `onFix` (via a ref so the
 * watcher isn't restarted on re-render).
 *
 * - Website / PWA: the browser's geolocation, which stops while the screen is off.
 * - Android app with `background`: a native foreground service keeps GPS running with the
 *   screen off and also writes every fix to a native log. If Android pauses the app's web
 *   code, the fixes it missed are replayed from that log when the app is visible again,
 *   so the distance still adds up.
 */
export function useGps(enabled: boolean, onFix?: (fix: Fix) => void, background?: BackgroundOptions): GpsStatus {
  const [status, setStatus] = useState<GpsStatus>({ state: enabled ? 'waiting' : 'off' });
  const cb = useRef(onFix);
  cb.current = onFix;
  const bgTitle = background?.title;
  const bgMessage = background?.message;
  const sinceMs = background?.sinceMs;

  useEffect(() => {
    if (!enabled) {
      setStatus({ state: 'off' });
      return;
    }
    setStatus({ state: 'waiting' });
    const deliver = (fix: Fix) => {
      setStatus({ state: fix.acc <= 30 ? 'ok' : 'weak', accuracy: Math.round(fix.acc), lastFixAt: Date.now() });
      cb.current?.(fix);
    };

    if (isNative) {
      let stopped = false;
      let lastId = 0;
      let lastT = 0;
      let replaying = false;
      let liveSinceSync = 0;
      const useLog = !!bgMessage;

      const drainLog = async (emitFixes: boolean) => {
        if (!useLog || stopped || replaying) return;
        replaying = true;
        try {
          const { BackgroundGeolocation } = await import('@capgo/background-geolocation');
          for (;;) {
            if (stopped) return;
            const { entries } = await BackgroundGeolocation.getLocationLog({ afterId: lastId, limit: 1000 });
            if (!entries.length) break;
            for (const e of entries) {
              lastId = Math.max(lastId, e.id);
              const t = e.time ?? 0;
              if (emitFixes && t > lastT && (!sinceMs || t >= sinceMs)) {
                lastT = t;
                deliver({ lat: e.latitude, lng: e.longitude, acc: e.accuracy, t });
              }
            }
            if (entries.length < 1000) break;
          }
        } finally {
          replaying = false;
        }
      };

      const onVisible = async () => {
        if (document.visibilityState !== 'visible') return;
        await drainLog(true);
      };

      void (async () => {
        const { BackgroundGeolocation } = await import('@capgo/background-geolocation');
        if (stopped) return;
        if (useLog) {
          // Only clear the native log on a brand-new run; on crash/reload, replay missed fixes instead.
          const freshRun = !sinceMs || Date.now() - sinceMs < 10_000;
          if (freshRun) await BackgroundGeolocation.clearLocationLog().catch(() => undefined);
          else await drainLog(true).catch(() => undefined);
          if (stopped) return;
        }
        await BackgroundGeolocation.start(
          {
            requestPermissions: true,
            stale: false,
            distanceFilter: 0,
            ...(bgMessage ? { backgroundTitle: bgTitle ?? 'Hybrid', backgroundMessage: bgMessage, locationLog: true } : {}),
          },
          (loc, err) => {
            if (stopped) return;
            if (err) {
              setStatus({ state: err.code === 'NOT_AUTHORIZED' ? 'denied' : 'error' });
              return;
            }
            if (!loc) return;
            const maybeId = (loc as { id?: unknown }).id;
            if (typeof maybeId === 'number') lastId = Math.max(lastId, maybeId);
            const t = loc.time ?? Date.now();
            if (t <= lastT) return;
            lastT = t;
            deliver({ lat: loc.latitude, lng: loc.longitude, acc: loc.accuracy, t });
            // Periodically advance lastId so screen-off wakeups don't re-transfer old foreground fixes.
            if (useLog && ++liveSinceSync >= 120) {
              liveSinceSync = 0;
              void drainLog(false).catch(() => undefined);
            }
          },
        );
        // If unmounted while `start()` was in flight, stop the native foreground service immediately.
        if (stopped) await BackgroundGeolocation.stop().catch(() => undefined);
      })().catch(() => {
        if (!stopped) setStatus({ state: 'error' });
      });
      const vis = () => void onVisible();
      document.addEventListener('visibilitychange', vis);
      return () => {
        stopped = true;
        document.removeEventListener('visibilitychange', vis);
        void import('@capgo/background-geolocation').then(({ BackgroundGeolocation }) => BackgroundGeolocation.stop()).catch(() => undefined);
      };
    }

    if (!('geolocation' in navigator)) {
      setStatus({ state: 'unsupported' });
      return;
    }
    const id = navigator.geolocation.watchPosition(
      (p) => deliver({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, t: p.timestamp || Date.now() }),
      (err) => setStatus({ state: err.code === err.PERMISSION_DENIED ? 'denied' : 'error' }),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 30_000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [enabled, bgTitle, bgMessage, sinceMs]);

  return status;
}

export function gpsLabel(s: GpsStatus, now: number): { text: string; good: boolean } {
  if ((s.state === 'ok' || s.state === 'weak') && s.lastFixAt && now - s.lastFixAt > 15_000) return { text: 'GPS signal lost', good: false };
  switch (s.state) {
    case 'ok':
      return { text: `GPS ±${s.accuracy} m`, good: true };
    case 'weak':
      return { text: `Weak GPS ±${s.accuracy} m`, good: false };
    case 'waiting':
      return { text: 'Finding GPS…', good: false };
    case 'denied':
      return { text: 'Location blocked', good: false };
    case 'unsupported':
      return { text: 'No GPS on this device', good: false };
    case 'error':
      return { text: 'GPS unavailable', good: false };
    default:
      return { text: 'GPS off', good: false };
  }
}
