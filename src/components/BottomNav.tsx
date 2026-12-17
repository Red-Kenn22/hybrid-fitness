import { CalendarHeart, Dumbbell, House, TrendingUp, UtensilsCrossed } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { cx } from './ui';

export function BottomNav({ showCycle }: { showCycle: boolean }) {
  const items = [
    { to: '/', label: 'Today', icon: House, end: true },
    { to: '/food', label: 'Food', icon: UtensilsCrossed },
    { to: '/train', label: 'Train', icon: Dumbbell },
    ...(showCycle ? [{ to: '/cycle', label: 'Cycle', icon: CalendarHeart }] : []),
    { to: '/progress', label: 'Progress', icon: TrendingUp },
  ];

  return (
    <nav
      aria-label="Main"
      className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-[color:var(--card-border)] bg-surface/90 backdrop-blur-xl supports-[backdrop-filter]:bg-surface/78"
    >
      <ul className="mx-auto flex max-w-lg px-1 py-1">
        {items.map(({ to, label, icon: Icon, end }) => (
          <li key={to} className="flex-1">
            <NavLink
              to={to}
              end={end}
              className={({ isActive }) =>
                cx(
                  'flex min-h-13 flex-col items-center justify-center gap-0.5 text-[11px] transition',
                  isActive ? 'font-semibold text-accent' : 'font-medium text-muted hover:text-text',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={cx(
                      'flex h-7 w-12 items-center justify-center rounded-full transition-colors',
                      isActive ? 'bg-accent/15' : 'bg-transparent',
                    )}
                  >
                    <Icon className="size-5" strokeWidth={isActive ? 2.15 : 1.8} aria-hidden="true" />
                  </span>
                  {label}
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
