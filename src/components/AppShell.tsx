import { CloudOff, Settings } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, Outlet } from 'react-router-dom';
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
          <h1 className="truncate text-2xl font-extrabold tracking-tight">{title}</h1>
          {mode === 'demo' && (
            <span className="rounded-full bg-accent/15 px-2 py-0.5 text-[10px] font-bold tracking-wide text-accent uppercase">Demo</span>
          )}
        </div>
        {subtitle && <p className="text-sm text-muted">{subtitle}</p>}
      </div>
      <div className="flex items-center pt-3">
        {actions}
        <Link to="/settings" aria-label="Settings" className="inline-flex size-11 items-center justify-center rounded-full hover:bg-surface-2">
          <Settings className="size-5" aria-hidden="true" />
        </Link>
      </div>
    </header>
  );
}
