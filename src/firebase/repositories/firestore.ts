import {
  Bytes,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromCache,
  getDocs,
  getDocsFromCache,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  where,
  writeBatch,
  type DocumentReference,
  type Firestore,
  type Query,
} from 'firebase/firestore';
import { bodyOf, withBody } from '../../engines/measurements';
import { photoFromBackup } from '../../lib/backup';
import type { BackupData, BackupPhoto, CycleRecord, DailyLog, FoodItem, MealPlan, ProgressPhoto, Recipe, SavedMeal, UserProfile, WorkoutLog } from '../../types';
import type { DataStore } from './types';

const warn = (what: string) => (err: unknown) => console.warn(`[firestore] ${what} listener error`, err);

/** getDoc that falls back to the local cache when offline, and returns null if absent. */
async function readDoc<T>(ref: DocumentReference): Promise<T | null> {
  try {
    const snap = await getDoc(ref);
    return snap.exists() ? (snap.data() as T) : null;
  } catch {
    try {
      const snap = await getDocFromCache(ref);
      return snap.exists() ? (snap.data() as T) : null;
    } catch {
      return null;
    }
  }
}

/**
 * Authoritative read for merge-and-write flows: returns the doc, `null` when the server
 * confirms absence, or `undefined` when offline/unreadable for an uncached doc.
 */
async function readDocChecked<T>(ref: DocumentReference): Promise<T | null | undefined> {
  try {
    const snap = await getDoc(ref);
    return snap.exists() ? (snap.data() as T) : null;
  } catch {
    try {
      const snap = await getDocFromCache(ref);
      return snap.exists() ? (snap.data() as T) : undefined;
    } catch {
      return undefined;
    }
  }
}

/** getDocs with a cache fallback so queries still answer offline. */
async function readQuery<T>(q: Query): Promise<T[]> {
  try {
    return (await getDocs(q)).docs.map((d) => d.data() as T);
  } catch {
    try {
      return (await getDocsFromCache(q)).docs.map((d) => d.data() as T);
    } catch {
      return [];
    }
  }
}

/** Firestore stores binary as `Bytes`; the app works with Blobs. */
async function toBytes(blob: Blob): Promise<Bytes> {
  return Bytes.fromUint8Array(new Uint8Array(await blob.arrayBuffer()));
}
function toBlob(bytes: Bytes, type: string): Blob {
  return new Blob([bytes.toUint8Array() as Uint8Array<ArrayBuffer>], { type });
}

type PhotoDoc = Omit<ProgressPhoto, 'thumb'> & { thumb: Bytes; thumbType: string };
interface PhotoDataDoc {
  id: string;
  image: Bytes;
  type: string;
  bytes: number;
}

export function createFirestoreStore(db: Firestore, uid: string): DataStore {
  const userRef = doc(db, 'users', uid);
  const dailyLogsCol = collection(userRef, 'dailyLogs');
  const foodsCol = collection(userRef, 'foods');
  const cyclesCol = collection(userRef, 'cycles');
  const workoutsCol = collection(userRef, 'workoutLogs');
  const photosCol = collection(userRef, 'progressPhotos');
  const recipesCol = collection(userRef, 'recipes');
  const mealPlansCol = collection(userRef, 'mealPlans');
  const savedMealsCol = collection(userRef, 'savedMeals');
  const photoDataCol = collection(userRef, 'progressPhotoData');

  // Phase 1 stored waist/hips as metrics.waistCm / hipCm without the hasBody flag. Rewrite
  // those days once per device so the `hasBody == true` query finds them.
  const migrateKey = `hybrid:bodyMigrated:${uid}`;
  let migrated = false;
  const migrateLegacyBody = async () => {
    if (migrated) return;
    migrated = true;
    try {
      if (localStorage.getItem(migrateKey) === '1') return;
    } catch {
      /* storage blocked */
    }
    const found = new Map<string, DailyLog>();
    for (const field of ['metrics.waistCm', 'metrics.hipCm']) {
      (await readQuery<DailyLog>(query(dailyLogsCol, where(field, '>', 0)))).forEach((l) => found.set(l.date, l));
    }
    await Promise.all(
      [...found.values()].map((l) => setDoc(doc(dailyLogsCol, l.date), withBody(l, bodyOf(l.metrics))).catch(() => undefined)),
    );
    try {
      localStorage.setItem(migrateKey, '1');
    } catch {
      /* storage blocked */
    }
  };

  return {
    mode: 'firebase',
    profile: {
      watch: (cb) =>
        onSnapshot(
          userRef,
          { includeMetadataChanges: true },
          (s) => {
            // A cache-only "missing" result on a fresh device isn't proof the profile
            // doesn't exist — wait for the server before sending the user to onboarding.
            if (!s.exists() && s.metadata.fromCache) return;
            cb(s.exists() ? (s.data() as UserProfile) : null);
          },
          warn('profile'),
        ),
      save: (profile) => setDoc(userRef, profile),
    },
    dailyLogs: {
      watch: (date, cb) =>
        onSnapshot(doc(dailyLogsCol, date), (s) => cb(s.exists() ? (s.data() as DailyLog) : null), warn('dailyLog')),
      watchRange: (from, to, cb) =>
        onSnapshot(
          query(dailyLogsCol, where('date', '>=', from), where('date', '<=', to), orderBy('date')),
          (s) => cb(s.docs.map((d) => d.data() as DailyLog)),
          warn('dailyLogs range'),
        ),
      get: (date) => readDoc<DailyLog>(doc(dailyLogsCol, date)),
      getChecked: (date) => readDocChecked<DailyLog>(doc(dailyLogsCol, date)),
      getRangeChecked: async (from, to) => {
        try {
          const snap = await getDocs(query(dailyLogsCol, where('date', '>=', from), where('date', '<=', to), orderBy('date')));
          return snap.docs.map((d) => d.data() as DailyLog);
        } catch {
          return null;
        }
      },
      save: (log) => setDoc(doc(dailyLogsCol, log.date), log),
      watchMeasured: (cb) => {
        void migrateLegacyBody();
        return onSnapshot(
          query(dailyLogsCol, where('hasBody', '==', true)),
          (s) => cb(s.docs.map((d) => d.data() as DailyLog).sort((a, b) => a.date.localeCompare(b.date))),
          warn('measured days'),
        );
      },
    },
    foods: {
      watchAll: (cb) =>
        onSnapshot(
          query(foodsCol, orderBy('lastUsedAt', 'desc'), limit(500)),
          (s) => cb(s.docs.map((d) => d.data() as FoodItem)),
          warn('foods'),
        ),
      get: (id) => readDoc<FoodItem>(doc(foodsCol, id)),
      save: (food) => setDoc(doc(foodsCol, food.id), food),
      remove: (id) => deleteDoc(doc(foodsCol, id)),
    },
    recipes: {
      watchAll: (cb) =>
        onSnapshot(
          query(recipesCol, orderBy('updatedAt', 'desc')),
          (s) => cb(s.docs.map((d) => d.data() as Recipe)),
          warn('recipes'),
        ),
      save: (recipe) => setDoc(doc(recipesCol, recipe.id), recipe),
      remove: (id) => deleteDoc(doc(recipesCol, id)),
    },
    savedMeals: {
      watchAll: (cb) =>
        onSnapshot(
          query(savedMealsCol, orderBy('lastUsedAt', 'desc')),
          (s) => cb(s.docs.map((d) => d.data() as SavedMeal)),
          warn('saved meals'),
        ),
      save: (meal) => setDoc(doc(savedMealsCol, meal.id), meal),
      remove: (id) => deleteDoc(doc(savedMealsCol, id)),
    },
    backup: {
      dump: async ({ photos }) => {
        const all = <T,>(col: typeof foodsCol) => readQuery<T>(col);
        const [profile, dailyLogs, foods, recipes, savedMeals, mealPlans, workouts, cycles, photoDocs, photoData] = await Promise.all([
          readDoc<UserProfile>(userRef),
          all<DailyLog>(dailyLogsCol),
          all<FoodItem>(foodsCol),
          all<Recipe>(recipesCol),
          all<SavedMeal>(savedMealsCol),
          all<MealPlan>(mealPlansCol),
          all<WorkoutLog>(workoutsCol),
          all<CycleRecord>(cyclesCol),
          all<PhotoDoc>(photosCol),
          photos ? all<PhotoDataDoc>(photoDataCol) : Promise.resolve([] as PhotoDataDoc[]),
        ]);
        const images = new Map(photoData.map((d) => [d.id, d]));
        const b64 = (bytes: Bytes) => bytes.toBase64();
        const photoBackups: BackupPhoto[] = photoDocs.map(({ thumb, thumbType, ...rest }) => {
          const img = images.get(rest.id);
          const out: BackupPhoto = { meta: { ...rest, thumb: b64(thumb), thumbType } };
          if (img) out.image = { data: b64(img.image), type: img.type };
          return out;
        });
        return {
          app: 'hybrid',
          version: 1,
          exportedAt: new Date().toISOString(),
          profile,
          dailyLogs,
          foods,
          recipes,
          savedMeals,
          mealPlans,
          workouts,
          cycles,
          photos: photoBackups,
        } satisfies BackupData;
      },
      restore: async (data, { profile }) => {
        // Batches of up to 400 small documents; photos are written one at a time (they're large).
        const writes: [DocumentReference, object][] = [];
        if (profile && data.profile) writes.push([userRef, { ...data.profile, uid }]);
        data.dailyLogs.forEach((x) => writes.push([doc(dailyLogsCol, x.date), x]));
        data.foods.forEach((x) => writes.push([doc(foodsCol, x.id), x]));
        data.recipes.forEach((x) => writes.push([doc(recipesCol, x.id), x]));
        data.savedMeals.forEach((x) => writes.push([doc(savedMealsCol, x.id), x]));
        data.mealPlans.forEach((x) => writes.push([doc(mealPlansCol, x.id), x]));
        data.workouts.forEach((x) => writes.push([doc(workoutsCol, x.id), x]));
        data.cycles.forEach((x) => writes.push([doc(cyclesCol, x.id), x]));
        const commits: Promise<void>[] = [];
        for (let i = 0; i < writes.length; i += 400) {
          const batch = writeBatch(db);
          writes.slice(i, i + 400).forEach(([ref, value]) => batch.set(ref, value));
          commits.push(batch.commit());
        }
        for (const p of data.photos) {
          const { photo, image } = photoFromBackup(p);
          const { thumb, ...rest } = photo;
          const meta: PhotoDoc = { ...rest, thumb: await toBytes(thumb), thumbType: thumb.type };
          commits.push(setDoc(doc(photosCol, photo.id), meta));
          if (image) {
            const dataDoc: PhotoDataDoc = { id: photo.id, image: await toBytes(image), type: image.type, bytes: image.size };
            commits.push(setDoc(doc(photoDataCol, photo.id), dataDoc));
          }
        }
        // Online: await server acknowledgement so permission/size errors surface to the UI.
        // Offline: don't hang waiting for the network; local cache already holds the data.
        const done = Promise.all(commits);
        if (typeof navigator === 'undefined' || navigator.onLine) {
          await new Promise<void>((resolve, reject) => {
            const onOffline = () => resolve();
            if (typeof window !== 'undefined') window.addEventListener('offline', onOffline, { once: true });
            done.then(
              () => {
                if (typeof window !== 'undefined') window.removeEventListener('offline', onOffline);
                resolve();
              },
              (err) => {
                if (typeof window !== 'undefined') window.removeEventListener('offline', onOffline);
                reject(err);
              },
            );
          });
        } else {
          void done.catch((e: unknown) => console.error('[restore] write failed', e));
        }
        return writes.length + data.photos.length;
      },
    },
    mealPlans: {
      watch: (weekId, cb) => onSnapshot(doc(mealPlansCol, weekId), (s) => cb(s.exists() ? (s.data() as MealPlan) : null), warn('meal plan')),
      save: (plan) => setDoc(doc(mealPlansCol, plan.id), plan),
    },
    cycles: {
      watchAll: (cb) =>
        onSnapshot(
          query(cyclesCol, orderBy('startDate')),
          (s) => cb(s.docs.map((d) => d.data() as CycleRecord)),
          warn('cycles'),
        ),
      save: (cycle) => setDoc(doc(cyclesCol, cycle.id), cycle),
      remove: (id) => deleteDoc(doc(cyclesCol, id)),
    },
    workouts: {
      watchActive: (cb) =>
        onSnapshot(
          query(workoutsCol, where('status', '==', 'active'), limit(1)),
          (s) => cb(s.docs[0] ? (s.docs[0].data() as WorkoutLog) : null),
          warn('active workout'),
        ),
      watchRecent: (max, cb) =>
        onSnapshot(
          query(workoutsCol, orderBy('startedAt', 'desc'), limit(max)),
          (s) => cb(s.docs.map((d) => d.data() as WorkoutLog)),
          warn('recent workouts'),
        ),
      get: (id) => readDoc<WorkoutLog>(doc(workoutsCol, id)),
      save: (log) => setDoc(doc(workoutsCol, log.id), log),
      remove: (id) => deleteDoc(doc(workoutsCol, id)),
      lastWithExercise: async (exerciseId, excludeId) => {
        const logs = await readQuery<WorkoutLog>(
          query(workoutsCol, where('exerciseIds', 'array-contains', exerciseId), orderBy('startedAt', 'desc'), limit(3)),
        );
        return logs.find((l) => l.status === 'completed' && l.id !== excludeId) ?? null;
      },
      allWithExercise: async (exerciseId, excludeId) => {
        const logs = await readQuery<WorkoutLog>(query(workoutsCol, where('exerciseIds', 'array-contains', exerciseId)));
        return logs.filter((l) => l.status === 'completed' && l.id !== excludeId);
      },
      watchSince: (fromMs, cb) =>
        onSnapshot(
          query(workoutsCol, where('startedAt', '>=', fromMs), orderBy('startedAt')),
          (s) => cb(s.docs.map((d) => d.data() as WorkoutLog)),
          warn('workouts since'),
        ),
    },
    photos: {
      watchAll: (cb) =>
        onSnapshot(
          query(photosCol, orderBy('takenAt', 'desc')),
          (s) =>
            cb(
              s.docs.map((d) => {
                const { thumb, thumbType, ...rest } = d.data() as PhotoDoc;
                return { ...rest, thumb: toBlob(thumb, thumbType) };
              }),
            ),
          warn('photos'),
        ),
      getImage: async (id) => {
        const d = await readDoc<PhotoDataDoc>(doc(photoDataCol, id));
        return d ? toBlob(d.image, d.type) : null;
      },
      save: async (photo, image) => {
        const { thumb, ...rest } = photo;
        const [thumbBytes, imageBytes] = await Promise.all([toBytes(thumb), toBytes(image)]);
        const batch = writeBatch(db);
        const meta: PhotoDoc = { ...rest, thumb: thumbBytes, thumbType: thumb.type };
        const data: PhotoDataDoc = { id: photo.id, image: imageBytes, type: image.type, bytes: image.size };
        batch.set(doc(photosCol, photo.id), meta);
        batch.set(doc(photoDataCol, photo.id), data);
        await batch.commit();
      },
      update: async (photo) => {
        const { thumb, ...rest } = photo;
        const meta: PhotoDoc = { ...rest, thumb: await toBytes(thumb), thumbType: thumb.type };
        await setDoc(doc(photosCol, photo.id), meta);
      },
      remove: async (id) => {
        const batch = writeBatch(db);
        batch.delete(doc(photosCol, id));
        batch.delete(doc(photoDataCol, id));
        await batch.commit();
      },
    },
  };
}
