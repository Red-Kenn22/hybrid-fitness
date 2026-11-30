import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { isFirebaseConfigured } from '../../firebase/config';
import { clearLocalStore, seedDemoData, type AppMode } from '../../firebase/repositories';
import { DEMO_UID } from '../../firebase/repositories/local';
import { isNative, nativeGoogleIdToken, nativeGoogleSignOut } from '../../native/platform';

export interface AuthUser {
  uid: string;
  displayName: string;
  email?: string;
}

interface AuthContextValue {
  status: 'loading' | 'signedOut' | 'signedIn';
  user: AuthUser | null;
  mode: AppMode;
  firebaseAvailable: boolean;
  signInWithGoogle(): Promise<void>;
  signInWithEmail(email: string, password: string): Promise<void>;
  signUpWithEmail(email: string, password: string): Promise<void>;
  resetPassword(email: string): Promise<void>;
  /** Enter Local Demo Mode, either with sample data or blank (to test onboarding). */
  enterDemo(withSampleData: boolean): Promise<void>;
  signOut(): Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

// Only a non-critical UI preference lives in localStorage (iOS may evict it; that's fine).
const MODE_KEY = 'hybrid:mode';
const DEMO_USER: AuthUser = { uid: DEMO_UID, displayName: 'Demo athlete' };

function readStoredMode(): AppMode | null {
  try {
    return localStorage.getItem(MODE_KEY) === 'demo' ? 'demo' : null;
  } catch {
    return null;
  }
}
function storeMode(mode: AppMode | null) {
  try {
    if (mode) localStorage.setItem(MODE_KEY, mode);
    else localStorage.removeItem(MODE_KEY);
  } catch {
    /* storage unavailable — demo mode just won't persist across reloads */
  }
}

const loadAuth = async () => {
  const [{ getFirebase }, authMod] = await Promise.all([import('../../firebase/client'), import('firebase/auth')]);
  return { auth: getFirebase().auth, ...authMod };
};

export function friendlyAuthError(err: unknown): string {
  const code = typeof err === 'object' && err && 'code' in err ? String((err as { code: unknown }).code) : '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Email or password is incorrect.';
    case 'auth/email-already-in-use':
      return 'An account already exists with that email — try signing in.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.';
    case 'auth/invalid-email':
      return 'That email address looks wrong.';
    case 'auth/network-request-failed':
      return 'No connection — sign-in needs the internet the first time.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Sign-in was cancelled.';
    case 'auth/unauthorized-domain':
      return 'This domain isn’t authorised in Firebase Console → Authentication → Settings.';
    case 'auth/operation-not-allowed':
      return 'This sign-in method isn’t enabled in Firebase Console.';
    default:
      return err instanceof Error ? err.message : 'Something went wrong.';
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<AppMode>(() => (isFirebaseConfigured ? (readStoredMode() ?? 'firebase') : 'demo'));
  const [status, setStatus] = useState<AuthContextValue['status']>('loading');
  const [user, setUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    if (mode === 'demo') {
      if (readStoredMode() === 'demo') {
        setUser(DEMO_USER);
        setStatus('signedIn');
      } else {
        setUser(null);
        setStatus('signedOut');
      }
      return;
    }
    let unsub: (() => void) | undefined;
    let cancelled = false;
    void loadAuth().then(({ auth, onAuthStateChanged, getRedirectResult }) => {
      if (cancelled) return;
      getRedirectResult(auth).catch(() => undefined);
      unsub = onAuthStateChanged(auth, (u) => {
        if (u) {
          setUser({ uid: u.uid, displayName: u.displayName ?? u.email?.split('@')[0] ?? 'Athlete', ...(u.email ? { email: u.email } : {}) });
          setStatus('signedIn');
        } else {
          setUser(null);
          setStatus('signedOut');
        }
      });
    });
    return () => {
      cancelled = true;
      unsub?.();
    };
  }, [mode]);

  const signInWithGoogle = useCallback(async () => {
    const { auth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, signInWithCredential } = await loadAuth();
    if (isNative) {
      // Popups don't work inside the Android app: use Android's own Google sign-in, then
      // hand its ID token to Firebase.
      const idToken = await nativeGoogleIdToken();
      await signInWithCredential(auth, GoogleAuthProvider.credential(idToken));
      return;
    }
    const provider = new GoogleAuthProvider();
    try {
      await signInWithPopup(auth, provider);
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
        await signInWithRedirect(auth, provider);
        return;
      }
      throw err;
    }
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    const { auth, signInWithEmailAndPassword } = await loadAuth();
    await signInWithEmailAndPassword(auth, email.trim(), password);
  }, []);

  const signUpWithEmail = useCallback(async (email: string, password: string) => {
    const { auth, createUserWithEmailAndPassword } = await loadAuth();
    await createUserWithEmailAndPassword(auth, email.trim(), password);
  }, []);

  const resetPassword = useCallback(async (email: string) => {
    const { auth, sendPasswordResetEmail } = await loadAuth();
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const enterDemo = useCallback(async (withSampleData: boolean) => {
    if (withSampleData) await seedDemoData();
    else await clearLocalStore();
    storeMode('demo');
    setMode('demo');
    setUser(DEMO_USER);
    setStatus('signedIn');
  }, []);

  const signOut = useCallback(async () => {
    if (mode === 'demo') {
      storeMode(null);
      setUser(null);
      setStatus('signedOut');
      if (isFirebaseConfigured) setMode('firebase');
      return;
    }
    const { auth, signOut: fbSignOut } = await loadAuth();
    await fbSignOut(auth);
    await nativeGoogleSignOut();
    const [{ setGeminiConfig }, { clearHealthState }] = await Promise.all([
      import('../../lib/gemini'),
      import('../../native/health'),
    ]);
    setGeminiConfig(null);
    clearHealthState();
  }, [mode]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      mode,
      firebaseAvailable: isFirebaseConfigured,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      resetPassword,
      enterDemo,
      signOut,
    }),
    [status, user, mode, signInWithGoogle, signInWithEmail, signUpWithEmail, resetPassword, enterDemo, signOut],
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth(): AuthContextValue {
  const ctx = use(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
