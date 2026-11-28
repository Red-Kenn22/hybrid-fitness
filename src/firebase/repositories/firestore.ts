import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromCache,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  where,
  type DocumentReference,
  type Firestore,
} from 'firebase/firestore';
import type { CycleRecord, DailyLog, FoodItem, UserProfile } from '../../types';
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

export function createFirestoreStore(db: Firestore, uid: string): DataStore {
  const userRef = doc(db, 'users', uid);
  const dailyLogsCol = collection(userRef, 'dailyLogs');
  const foodsCol = collection(userRef, 'foods');
  const cyclesCol = collection(userRef, 'cycles');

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
  };
}
