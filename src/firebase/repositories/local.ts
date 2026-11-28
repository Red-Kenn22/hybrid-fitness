import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { CycleRecord, DailyLog, FoodItem, UserProfile } from '../../types';
import type { DataStore, Unsubscribe } from './types';

/**
 * Local Demo Mode store: IndexedDB in this browser only, with an in-process emitter
 * (plus BroadcastChannel for other tabs) so watchers behave like Firestore snapshots.
 */

interface DemoDB extends DBSchema {
  profile: { key: string; value: UserProfile };
  dailyLogs: { key: string; value: DailyLog };
  foods: { key: string; value: FoodItem };
  cycles: { key: string; value: CycleRecord };
}

type Channel = 'profile' | 'dailyLogs' | 'foods' | 'cycles';

const DB_NAME = 'hybrid-demo';
export const DEMO_UID = 'demo';

let dbPromise: Promise<IDBPDatabase<DemoDB>> | null = null;
function getDb() {
  dbPromise ??= openDB<DemoDB>(DB_NAME, 1, {
    upgrade(db) {
      db.createObjectStore('profile');
      db.createObjectStore('dailyLogs');
      db.createObjectStore('foods');
      db.createObjectStore('cycles');
    },
  });
  return dbPromise;
}

const listeners = new Map<Channel, Set<() => void>>();
const bc = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('hybrid-demo') : null;

function emitLocal(ch: Channel) {
  listeners.get(ch)?.forEach((fn) => fn());
}
function emit(ch: Channel) {
  emitLocal(ch);
  bc?.postMessage(ch);
}
if (bc) bc.onmessage = (e: MessageEvent<Channel>) => emitLocal(e.data);

function subscribe(ch: Channel, run: () => Promise<void>): Unsubscribe {
  let active = true;
  const fn = () => {
    if (active) void run();
  };
  if (!listeners.has(ch)) listeners.set(ch, new Set());
  listeners.get(ch)!.add(fn);
  fn();
  return () => {
    active = false;
    listeners.get(ch)?.delete(fn);
  };
}

/** structuredClone guards against callers mutating objects held by watchers. */
const clone = <T>(v: T): T => structuredClone(v);

export function createLocalStore(): DataStore {
  return {
    mode: 'demo',
    profile: {
      watch: (cb) =>
        subscribe('profile', async () => {
          const p = await (await getDb()).get('profile', DEMO_UID);
          cb(p ? clone(p) : null);
        }),
      save: async (profile) => {
        await (await getDb()).put('profile', clone(profile), DEMO_UID);
        emit('profile');
      },
    },
    dailyLogs: {
      watch: (date, cb) =>
        subscribe('dailyLogs', async () => {
          const log = await (await getDb()).get('dailyLogs', date);
          cb(log ? clone(log) : null);
        }),
      watchRange: (from, to, cb) =>
        subscribe('dailyLogs', async () => {
          const logs = await (await getDb()).getAll('dailyLogs', IDBKeyRange.bound(from, to));
          cb(logs.map(clone));
        }),
      get: async (date) => {
        const log = await (await getDb()).get('dailyLogs', date);
        return log ? clone(log) : null;
      },
      save: async (log) => {
        await (await getDb()).put('dailyLogs', clone(log), log.date);
        emit('dailyLogs');
      },
    },
    foods: {
      watchAll: (cb) =>
        subscribe('foods', async () => {
          const foods = await (await getDb()).getAll('foods');
          cb(foods.sort((a, b) => b.lastUsedAt - a.lastUsedAt).map(clone));
        }),
      get: async (id) => {
        const f = await (await getDb()).get('foods', id);
        return f ? clone(f) : null;
      },
      save: async (food) => {
        await (await getDb()).put('foods', clone(food), food.id);
        emit('foods');
      },
      remove: async (id) => {
        await (await getDb()).delete('foods', id);
        emit('foods');
      },
    },
    cycles: {
      watchAll: (cb) =>
        subscribe('cycles', async () => {
          const cycles = await (await getDb()).getAll('cycles');
          cb(cycles.sort((a, b) => a.startDate.localeCompare(b.startDate)).map(clone));
        }),
      save: async (cycle) => {
        await (await getDb()).put('cycles', clone(cycle), cycle.id);
        emit('cycles');
      },
      remove: async (id) => {
        await (await getDb()).delete('cycles', id);
        emit('cycles');
      },
    },
  };
}

/** Wipe every demo store. */
export async function clearLocalStore(): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['profile', 'dailyLogs', 'foods', 'cycles'], 'readwrite');
  await Promise.all([
    tx.objectStore('profile').clear(),
    tx.objectStore('dailyLogs').clear(),
    tx.objectStore('foods').clear(),
    tx.objectStore('cycles').clear(),
    tx.done,
  ]);
  (['profile', 'dailyLogs', 'foods', 'cycles'] as const).forEach(emit);
}

/** Write many records in one transaction (used by seeding). */
export async function bulkLoadLocalStore(data: {
  profile: UserProfile;
  dailyLogs: DailyLog[];
  foods: FoodItem[];
  cycles: CycleRecord[];
}): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['profile', 'dailyLogs', 'foods', 'cycles'], 'readwrite');
  const writes: Promise<unknown>[] = [tx.objectStore('profile').put(data.profile, DEMO_UID)];
  data.dailyLogs.forEach((l) => writes.push(tx.objectStore('dailyLogs').put(l, l.date)));
  data.foods.forEach((f) => writes.push(tx.objectStore('foods').put(f, f.id)));
  data.cycles.forEach((c) => writes.push(tx.objectStore('cycles').put(c, c.id)));
  await Promise.all([...writes, tx.done]);
  (['profile', 'dailyLogs', 'foods', 'cycles'] as const).forEach(emit);
}

export async function hasLocalProfile(): Promise<boolean> {
  return (await (await getDb()).get('profile', DEMO_UID)) !== undefined;
}
