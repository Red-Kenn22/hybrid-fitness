import { useCallback, useEffect, useRef, useState } from 'react';
import { useStore } from '../app/StoreProvider';
import { persist } from '../firebase/repositories';
import { emptyLog, finaliseLog } from '../lib/dailyLog';
import type { CycleRecord, DailyLog, FoodItem } from '../types';

/**
 * Live view of one day's log plus an `update` that applies a change to the latest
 * state, recomputes totals and writes the whole document (fire-and-forget).
 */
export function useDailyLog(date: string) {
  const store = useStore();
  const [log, setLog] = useState<DailyLog | null>(null);
  const [loaded, setLoaded] = useState(false);
  const latest = useRef<DailyLog | null>(null);

  useEffect(() => {
    setLoaded(false);
    setLog(null);
    latest.current = null;
    return store.dailyLogs.watch(date, (l) => {
      latest.current = l;
      setLog(l);
      setLoaded(true);
    });
  }, [store, date]);

  const update = useCallback(
    (fn: (current: DailyLog) => DailyLog) => {
      const base = latest.current ?? emptyLog(date);
      const next = finaliseLog(fn(base));
      latest.current = next;
      setLog(next);
      persist(store.dailyLogs.save(next));
    },
    [store, date],
  );

  return { log: log ?? emptyLog(date), exists: log !== null, loaded, update };
}

export function useLogRange(from: string, to: string) {
  const store = useStore();
  const [logs, setLogs] = useState<DailyLog[] | null>(null);
  useEffect(() => store.dailyLogs.watchRange(from, to, setLogs), [store, from, to]);
  return logs;
}

export function useFoods() {
  const store = useStore();
  const [foods, setFoods] = useState<FoodItem[] | null>(null);
  useEffect(() => store.foods.watchAll(setFoods), [store]);
  return foods;
}

export function useCycles() {
  const store = useStore();
  const [cycles, setCycles] = useState<CycleRecord[] | null>(null);
  useEffect(() => store.cycles.watchAll(setCycles), [store]);
  return cycles;
}

export function useOnline(): boolean {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}
