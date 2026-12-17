import { ChevronLeft, CloudOff, Settings } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, Outlet, useNavigate } from 'react-router-dom';
import { useProfile } from '../app/StoreProvider';
import { useAuth } from '../features/auth/AuthProvider';
import { useOnline } from '../hooks/data';
import { BottomNav } from './BottomNav';

export function AppShell() {
  const { profile } = useProfile();
  const online = useOnline();
  return (
    <div className="mx-auto min-h-dvh max-w-lg">
      {!online && (
        <div role="status" className="pt-safe sticky top-0 z-30 flex items-center justify-center gap-2 bg-surface-2 px-4 py-1.5 text-xs text-muted">
          <CloudOff className="size-3.5" aria-hidden="true" /> Offline — changes are saved on this device and sync later
        </div>
      )}
      <main className="px-4" style={{ paddingBottom: 'calc(5.5rem + env(safe-area-inset-bottom))' }}>
        <Outlet />
      </main>
      <BottomNav showCycle={profile.cycleSettings.enabled} />
    </div>
  );
}

export function ScreenHeader({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  const { mode } = useAuth();
  return (
    <header className="pt-safe flex items-center gap-2 pb-2">
      <div className="min-w-0 flex-1 pt-3">
        <div className="flex items-center gap-2">
          <h1 className="truncate text-[26px] leading-tight font-bold tracking-[-0.025em]">{title}</h1>
          {mode === 'demo' && (
            <span className="rounded-full bg-accent/15 px-2 py-0.5 text-[10px] font-bold tracking-wide text-accent uppercase">Demo</span>
          )}
        </div>
        {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
      </div>
      <div className="flex items-center gap-1 pt-3">
        {actions}
        <Link
          to="/settings"
          aria-label="Settings"
          className="inline-flex size-10 items-center justify-center rounded-full bg-surface/80 text-text transition hover:bg-surface-2 active:scale-95"
        >
          <Settings className="size-5" strokeWidth={1.9} aria-hidden="true" />
        </Link>
      </div>
    </header>
  );
}

/** Header for a sub-screen: back arrow (history back, or `fallback` on a fresh load) + title. */
export function SubScreenHeader({ title, fallback, actions }: { title: ReactNode; fallback: string; actions?: ReactNode }) {
  const navigate = useNavigate();
  return (
    <header className="pt-safe flex items-center gap-1 pb-2">
      <button
        type="button"
        aria-label="Back"
        onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate(fallback, { replace: true }))}
        className="mt-3 -ml-2 inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-surface-2/80 active:scale-95"
      >
        <ChevronLeft className="size-6" strokeWidth={1.9} aria-hidden="true" />
      </button>
      <h1 className="min-w-0 flex-1 truncate pt-3 text-2xl font-bold tracking-[-0.025em]">{title}</h1>
      {actions && <div className="flex items-center pt-3">{actions}</div>}
    </header>
  );
}
