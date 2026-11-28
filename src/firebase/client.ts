import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';
import { firebaseConfig, isFirebaseConfigured } from './config';

let cached: { app: FirebaseApp; auth: Auth; db: Firestore } | null = null;

/** Lazily initialise Firebase with an IndexedDB-backed, multi-tab offline cache. */
export function getFirebase() {
  if (!isFirebaseConfigured) throw new Error('Firebase is not configured — add VITE_FIREBASE_* to .env.local');
  if (!cached) {
    const app = initializeApp(firebaseConfig);
    const auth = getAuth(app);
    const db = initializeFirestore(app, {
      localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
      // Optional fields are often undefined in our types; let Firestore drop them.
      ignoreUndefinedProperties: true,
    });
    cached = { app, auth, db };
  }
  return cached;
}
