import { useEffect, useState } from 'react';
import { useStore } from '../app/StoreProvider';
import type { WorkoutLog } from '../types';

export function useActiveWorkout() {
  const store = useStore();
  const [log, setLog] = useState<WorkoutLog | null | undefined>(undefined);
  useEffect(() => store.workouts.watchActive(setLog), [store]);
  return log;
}

export function useRecentWorkouts(max = 20) {
  const store = useStore();
  const [logs, setLogs] = useState<WorkoutLog[] | null>(null);
  useEffect(() => store.workouts.watchRecent(max, setLogs), [store, max]);
  return logs;
}

/**
 * Keep the screen awake while `active`. Wake locks are released automatically when the
 * tab is hidden, so re-acquire on return. Fails silently where unsupported.
 */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return;
    let sentinel: WakeLockSentinel | null = null;
    let cancelled = false;
    const acquire = async () => {
      try {
        const s = await navigator.wakeLock.request('screen');
        if (cancelled) void s.release();
        else sentinel = s;
      } catch {
        /* denied (battery saver, not visible…) — ignore */
      }
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') void acquire();
    };
    void acquire();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
      void sentinel?.release().catch(() => undefined);
    };
  }, [active]);
}

/** Re-render every `ms` while enabled (for clocks). */
export function useNow(enabled: boolean, ms = 250): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!enabled) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), ms);
    return () => window.clearInterval(id);
  }, [enabled, ms]);
  return now;
}

/** Every session since `fromMs` (one range query; used by Progress charts). */
export function useWorkoutsSince(fromMs: number) {
  const store = useStore();
  const [logs, setLogs] = useState<WorkoutLog[] | null>(null);
  useEffect(() => store.workouts.watchSince(fromMs, setLogs), [store, fromMs]);
  return logs;
}
