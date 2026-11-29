import {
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
  type DocumentReference,
  type Firestore,
  type Query,
} from 'firebase/firestore';
import type { CycleRecord, DailyLog, FoodItem, UserProfile, WorkoutLog } from '../../types';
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

export function createFirestoreStore(db: Firestore, uid: string): DataStore {
  const userRef = doc(db, 'users', uid);
  const dailyLogsCol = collection(userRef, 'dailyLogs');
  const foodsCol = collection(userRef, 'foods');
  const cyclesCol = collection(userRef, 'cycles');
  const workoutsCol = collection(userRef, 'workoutLogs');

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
      save: (log) => setDoc(doc(dailyLogsCol, log.date), log),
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
    },
  };
}
