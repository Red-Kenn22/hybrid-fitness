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
      const useLog = !!bgMessage;
      const onVisible = async () => {
        if (document.visibilityState !== 'visible' || !useLog || stopped) return;
        const { BackgroundGeolocation } = await import('@capgo/background-geolocation');
        // Replay anything logged while the web code was paused (oldest first, in pages).
        for (;;) {
          const { entries } = await BackgroundGeolocation.getLocationLog({ afterId: lastId, limit: 1000 });
          if (!entries.length) break;
          for (const e of entries) {
            lastId = Math.max(lastId, e.id);
            const t = e.time ?? 0;
            if (t > lastT) {
              lastT = t;
              deliver({ lat: e.latitude, lng: e.longitude, acc: e.accuracy, t });
            }
          }
          if (entries.length < 1000) break;
        }
      };
      void (async () => {
        const { BackgroundGeolocation } = await import('@capgo/background-geolocation');
        if (stopped) return;
        if (useLog) await BackgroundGeolocation.clearLocationLog().catch(() => undefined);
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
            const t = loc.time ?? Date.now();
            if (t <= lastT) return;
            lastT = t;
            deliver({ lat: loc.latitude, lng: loc.longitude, acc: loc.accuracy, t });
          },
        );
      })().catch(() => setStatus({ state: 'error' }));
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
  }, [enabled, bgTitle, bgMessage]);

  return status;
}

export function gpsLabel(s: GpsStatus, now: number): { text: string; good: boolean } {
  if (s.state === 'ok' && s.lastFixAt && now - s.lastFixAt > 15_000) return { text: 'GPS signal lost', good: false };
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
