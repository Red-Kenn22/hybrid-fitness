import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { bodyOf, hasAnyBody } from '../../engines/measurements';
import { photoFromBackup, photoToBackup } from '../../lib/backup';
import type { BackupData, CycleRecord, DailyLog, FoodItem, MealPlan, ProgressPhoto, Recipe, SavedMeal, UserProfile, WorkoutLog } from '../../types';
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
  workouts: { key: string; value: WorkoutLog };
  photos: { key: string; value: ProgressPhoto };
  photoImages: { key: string; value: Blob };
  recipes: { key: string; value: Recipe };
  mealPlans: { key: string; value: MealPlan };
  savedMeals: { key: string; value: SavedMeal };
}

type Channel = 'profile' | 'dailyLogs' | 'foods' | 'cycles' | 'workouts' | 'photos' | 'recipes' | 'mealPlans' | 'savedMeals';
const ALL_STORES = ['profile', 'dailyLogs', 'foods', 'cycles', 'workouts', 'photos', 'photoImages', 'recipes', 'mealPlans', 'savedMeals'] as const;
const CHANNELS: readonly Channel[] = ['profile', 'dailyLogs', 'foods', 'cycles', 'workouts', 'photos', 'recipes', 'mealPlans', 'savedMeals'];

const DB_NAME = 'hybrid-demo';
export const DEMO_UID = 'demo';

let dbPromise: Promise<IDBPDatabase<DemoDB>> | null = null;
function getDb() {
  dbPromise ??= openDB<DemoDB>(DB_NAME, 5, {
    upgrade(db, oldVersion) {
      if (oldVersion < 1) {
        db.createObjectStore('profile');
        db.createObjectStore('dailyLogs');
        db.createObjectStore('foods');
        db.createObjectStore('cycles');
      }
      if (oldVersion < 2) db.createObjectStore('workouts');
      if (oldVersion < 3) {
        db.createObjectStore('photos');
        db.createObjectStore('photoImages');
      }
      if (oldVersion < 4) {
        db.createObjectStore('recipes');
        db.createObjectStore('mealPlans');
      }
      if (oldVersion < 5) db.createObjectStore('savedMeals');
    },
    // A newer version (another tab, or the app after an update) needs to upgrade: close this
    // connection so it isn't blocked; the next call here reopens at the new version.
    blocking() {
      const p = dbPromise;
      dbPromise = null;
      void p?.then((db) => db.close());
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
      getChecked: async (date) => {
        const log = await (await getDb()).get('dailyLogs', date);
        return log ? clone(log) : null;
      },
      getRangeChecked: async (from, to) => {
        const logs = await (await getDb()).getAll('dailyLogs', IDBKeyRange.bound(from, to));
        return logs.map(clone);
      },
      save: async (log) => {
        await (await getDb()).put('dailyLogs', clone(log), log.date);
        emit('dailyLogs');
      },
      watchMeasured: (cb) =>
        subscribe('dailyLogs', async () => {
          const logs = await (await getDb()).getAll('dailyLogs');
          cb(logs.filter((l) => hasAnyBody(bodyOf(l.metrics))).map(clone));
        }),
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
    recipes: {
      watchAll: (cb) =>
        subscribe('recipes', async () => {
          const all = await (await getDb()).getAll('recipes');
          cb(all.sort((a, b) => b.updatedAt - a.updatedAt).map(clone));
        }),
      save: async (recipe) => {
        await (await getDb()).put('recipes', clone(recipe), recipe.id);
        emit('recipes');
      },
      remove: async (id) => {
        await (await getDb()).delete('recipes', id);
        emit('recipes');
      },
    },
    savedMeals: {
      watchAll: (cb) =>
        subscribe('savedMeals', async () => {
          const all = await (await getDb()).getAll('savedMeals');
          cb(all.sort((a, b) => b.lastUsedAt - a.lastUsedAt).map(clone));
        }),
      save: async (meal) => {
        await (await getDb()).put('savedMeals', clone(meal), meal.id);
        emit('savedMeals');
      },
      remove: async (id) => {
        await (await getDb()).delete('savedMeals', id);
        emit('savedMeals');
      },
    },
    backup: {
      dump: async ({ photos }) => {
        const db = await getDb();
        const photoMeta = await db.getAll('photos');
        return {
          app: 'hybrid',
          version: 1,
          exportedAt: new Date().toISOString(),
          profile: (await db.get('profile', DEMO_UID)) ?? null,
          dailyLogs: await db.getAll('dailyLogs'),
          foods: await db.getAll('foods'),
          recipes: await db.getAll('recipes'),
          savedMeals: await db.getAll('savedMeals'),
          mealPlans: await db.getAll('mealPlans'),
          workouts: await db.getAll('workouts'),
          cycles: await db.getAll('cycles'),
          photos: await Promise.all(photoMeta.map(async (p) => photoToBackup(p, photos ? await db.get('photoImages', p.id) : null))),
        } satisfies BackupData;
      },
      restore: async (data, { profile }) => {
        const db = await getDb();
        const tx = db.transaction([...ALL_STORES], 'readwrite');
        const w: Promise<unknown>[] = [];
        if (profile && data.profile) w.push(tx.objectStore('profile').put({ ...data.profile, uid: DEMO_UID }, DEMO_UID));
        data.dailyLogs.forEach((x) => w.push(tx.objectStore('dailyLogs').put(x, x.date)));
        data.foods.forEach((x) => w.push(tx.objectStore('foods').put(x, x.id)));
        data.recipes.forEach((x) => w.push(tx.objectStore('recipes').put(x, x.id)));
        data.savedMeals.forEach((x) => w.push(tx.objectStore('savedMeals').put(x, x.id)));
        data.mealPlans.forEach((x) => w.push(tx.objectStore('mealPlans').put(x, x.id)));
        data.workouts.forEach((x) => w.push(tx.objectStore('workouts').put(x, x.id)));
        data.cycles.forEach((x) => w.push(tx.objectStore('cycles').put(x, x.id)));
        for (const p of data.photos) {
          const { photo, image } = photoFromBackup(p);
          w.push(tx.objectStore('photos').put(photo, photo.id));
          if (image) w.push(tx.objectStore('photoImages').put(image, photo.id));
        }
        await Promise.all([...w, tx.done]);
        CHANNELS.forEach(emit);
        return w.length;
      },
    },
    mealPlans: {
      watch: (weekId, cb) =>
        subscribe('mealPlans', async () => {
          const p = await (await getDb()).get('mealPlans', weekId);
          cb(p ? clone(p) : null);
        }),
      save: async (plan) => {
        await (await getDb()).put('mealPlans', clone(plan), plan.id);
        emit('mealPlans');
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
    workouts: {
      watchActive: (cb) =>
        subscribe('workouts', async () => {
          const all = await (await getDb()).getAll('workouts');
          const active = all.filter((w) => w.status === 'active').sort((a, b) => b.startedAt - a.startedAt)[0];
          cb(active ? clone(active) : null);
        }),
      watchRecent: (max, cb) =>
        subscribe('workouts', async () => {
          const all = await (await getDb()).getAll('workouts');
          cb(all.sort((a, b) => b.startedAt - a.startedAt).slice(0, max).map(clone));
        }),
      get: async (id) => {
        const w = await (await getDb()).get('workouts', id);
        return w ? clone(w) : null;
      },
      save: async (log) => {
        await (await getDb()).put('workouts', clone(log), log.id);
        emit('workouts');
      },
      remove: async (id) => {
        await (await getDb()).delete('workouts', id);
        emit('workouts');
      },
      lastWithExercise: async (exerciseId, excludeId) => {
        const all = await (await getDb()).getAll('workouts');
        const hit = all
          .filter((w) => w.status === 'completed' && w.id !== excludeId && w.exerciseIds.includes(exerciseId))
          .sort((a, b) => b.startedAt - a.startedAt)[0];
        return hit ? clone(hit) : null;
      },
      allWithExercise: async (exerciseId, excludeId) => {
        const all = await (await getDb()).getAll('workouts');
        return all
          .filter((w) => w.status === 'completed' && w.id !== excludeId && w.exerciseIds.includes(exerciseId))
          .map(clone);
      },
      watchSince: (fromMs, cb) =>
        subscribe('workouts', async () => {
          const all = await (await getDb()).getAll('workouts');
          cb(all.filter((w) => w.startedAt >= fromMs).sort((a, b) => a.startedAt - b.startedAt).map(clone));
        }),
    },
    photos: {
      watchAll: (cb) =>
        subscribe('photos', async () => {
          const all = await (await getDb()).getAll('photos');
          cb(all.sort((a, b) => b.takenAt - a.takenAt));
        }),
      getImage: async (id) => (await (await getDb()).get('photoImages', id)) ?? null,
      save: async (photo, image) => {
        const db = await getDb();
        const tx = db.transaction(['photos', 'photoImages'], 'readwrite');
        await Promise.all([tx.objectStore('photos').put(photo, photo.id), tx.objectStore('photoImages').put(image, photo.id), tx.done]);
        emit('photos');
      },
      update: async (photo) => {
        await (await getDb()).put('photos', photo, photo.id);
        emit('photos');
      },
      remove: async (id) => {
        const db = await getDb();
        const tx = db.transaction(['photos', 'photoImages'], 'readwrite');
        await Promise.all([tx.objectStore('photos').delete(id), tx.objectStore('photoImages').delete(id), tx.done]);
        emit('photos');
      },
    },
  };
}

/** Wipe every demo store. */
export async function clearLocalStore(): Promise<void> {
  const db = await getDb();
  const tx = db.transaction([...ALL_STORES], 'readwrite');
  await Promise.all([...ALL_STORES.map((s) => tx.objectStore(s).clear()), tx.done]);
  CHANNELS.forEach(emit);
}

/** Write many records in one transaction (used by seeding). */
export async function bulkLoadLocalStore(data: {
  profile: UserProfile;
  dailyLogs: DailyLog[];
  foods: FoodItem[];
  cycles: CycleRecord[];
  workouts: WorkoutLog[];
  recipes?: Recipe[];
  mealPlans?: MealPlan[];
}): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['profile', 'dailyLogs', 'foods', 'cycles', 'workouts', 'recipes', 'mealPlans'], 'readwrite');
  const writes: Promise<unknown>[] = [tx.objectStore('profile').put(data.profile, DEMO_UID)];
  data.dailyLogs.forEach((l) => writes.push(tx.objectStore('dailyLogs').put(l, l.date)));
  data.foods.forEach((f) => writes.push(tx.objectStore('foods').put(f, f.id)));
  data.cycles.forEach((c) => writes.push(tx.objectStore('cycles').put(c, c.id)));
  data.workouts.forEach((w) => writes.push(tx.objectStore('workouts').put(w, w.id)));
  data.recipes?.forEach((r) => writes.push(tx.objectStore('recipes').put(r, r.id)));
  data.mealPlans?.forEach((p) => writes.push(tx.objectStore('mealPlans').put(p, p.id)));
  await Promise.all([...writes, tx.done]);
  CHANNELS.forEach(emit);
}

/** Add demo photos (built separately because drawing them needs a canvas). */
export async function bulkLoadLocalPhotos(items: { photo: ProgressPhoto; image: Blob }[]): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['photos', 'photoImages'], 'readwrite');
  const writes = items.flatMap(({ photo, image }) => [tx.objectStore('photos').put(photo, photo.id), tx.objectStore('photoImages').put(image, photo.id)]);
  await Promise.all([...writes, tx.done]);
  emit('photos');
}

export async function hasLocalProfile(): Promise<boolean> {
  return (await (await getDb()).get('profile', DEMO_UID)) !== undefined;
}
