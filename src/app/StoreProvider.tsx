import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { createStore, persist, type DataStore } from '../firebase/repositories';
import type { UserProfile } from '../types';
import type { AuthUser } from '../features/auth/AuthProvider';
import type { AppMode } from '../firebase/repositories';

interface StoreContextValue {
  store: DataStore;
  user: AuthUser;
  /** undefined while loading, null when the user hasn't onboarded yet. */
  profile: UserProfile | null | undefined;
  saveProfile(next: UserProfile): void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({
  user,
  mode,
  children,
  fallback,
}: {
  user: AuthUser;
  mode: AppMode;
  children: ReactNode;
  fallback: ReactNode;
}) {
  const [store, setStore] = useState<DataStore | null>(null);
  const [profile, setProfile] = useState<UserProfile | null | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    setStore(null);
    setProfile(undefined);
    void createStore(mode, user.uid).then((s) => {
      if (!cancelled) setStore(s);
    });
    return () => {
      cancelled = true;
    };
  }, [mode, user.uid]);

  useEffect(() => {
    if (!store) return;
    return store.profile.watch(setProfile);
  }, [store]);

  const saveProfile = useCallback(
    (next: UserProfile) => {
      if (!store) return;
      const withTs = { ...next, updatedAt: Date.now() };
      setProfile(withTs);
      persist(store.profile.save(withTs));
    },
    [store],
  );

  const value = useMemo(
    () => (store ? { store, user, profile, saveProfile } : null),
    [store, user, profile, saveProfile],
  );

  if (!value) return <>{fallback}</>;
  return <StoreContext value={value}>{children}</StoreContext>;
}

export function useStoreContext(): StoreContextValue {
  const ctx = use(StoreContext);
  if (!ctx) throw new Error('useStoreContext must be used inside <StoreProvider>');
  return ctx;
}

export function useStore(): DataStore {
  return useStoreContext().store;
}

/** The loaded profile. Only call below the onboarding gate. */
export function useProfile(): { profile: UserProfile; saveProfile: (p: UserProfile) => void } {
  const { profile, saveProfile } = useStoreContext();
  if (!profile) throw new Error('useProfile called before the profile loaded');
  return { profile, saveProfile };
}
