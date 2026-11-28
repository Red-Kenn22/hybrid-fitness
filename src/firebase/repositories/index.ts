import { isFirebaseConfigured } from '../config';
import { bulkLoadLocalStore, clearLocalStore, createLocalStore } from './local';
import type { AppMode, DataStore } from './types';

export type { AppMode, DataStore, Unsubscribe } from './types';
export { persist } from './types';

/** Build the store for a signed-in user. The Firebase SDK is only loaded in firebase mode. */
export async function createStore(mode: AppMode, uid: string): Promise<DataStore> {
  if (mode === 'firebase' && isFirebaseConfigured) {
    const [{ getFirebase }, { createFirestoreStore }] = await Promise.all([
      import('../client'),
      import('./firestore'),
    ]);
    return createFirestoreStore(getFirebase().db, uid);
  }
  return createLocalStore();
}

/** Replace all demo data with fresh seed data (loaded lazily — it is only needed once). */
export async function seedDemoData(): Promise<void> {
  const { buildDemoData } = await import('./seed');
  await clearLocalStore();
  await bulkLoadLocalStore(buildDemoData());
}

export { clearLocalStore, hasLocalProfile } from './local';
