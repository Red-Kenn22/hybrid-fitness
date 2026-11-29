import { useEffect, useRef, useState } from 'react';
import type { Fix } from '../engines/running';

export type GpsState = 'off' | 'waiting' | 'ok' | 'weak' | 'denied' | 'unsupported' | 'error';

export interface GpsStatus {
  state: GpsState;
  accuracy?: number;
  lastFixAt?: number;
}

/**
 * Watch the phone's position while `enabled`. Every fix goes to `onFix` (via a ref so the
 * watcher isn't restarted on re-render). Note: browsers stop delivering positions while
 * the screen is off, which is why the run screen keeps the screen awake.
 */
export function useGps(enabled: boolean, onFix?: (fix: Fix) => void): GpsStatus {
  const [status, setStatus] = useState<GpsStatus>({ state: enabled ? 'waiting' : 'off' });
  const cb = useRef(onFix);
  cb.current = onFix;

  useEffect(() => {
    if (!enabled) {
      setStatus({ state: 'off' });
      return;
    }
    if (!('geolocation' in navigator)) {
      setStatus({ state: 'unsupported' });
      return;
    }
    setStatus({ state: 'waiting' });
    const id = navigator.geolocation.watchPosition(
      (p) => {
        const fix: Fix = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, t: p.timestamp || Date.now() };
        setStatus({ state: fix.acc <= 30 ? 'ok' : 'weak', accuracy: Math.round(fix.acc), lastFixAt: Date.now() });
        cb.current?.(fix);
      },
      (err) => setStatus({ state: err.code === err.PERMISSION_DENIED ? 'denied' : 'error' }),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 30_000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [enabled]);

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
