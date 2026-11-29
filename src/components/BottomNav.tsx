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
      className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-border/60 bg-bg/95 backdrop-blur supports-[backdrop-filter]:bg-bg/80"
    >
      <ul className="mx-auto flex max-w-lg">
        {items.map(({ to, label, icon: Icon, end }) => (
          <li key={to} className="flex-1">
            <NavLink
              to={to}
              end={end}
              className={({ isActive }) =>
                cx(
                  'flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition',
                  isActive ? 'text-accent' : 'text-muted',
                )
              }
            >
              <Icon className="size-6" aria-hidden="true" />
              {label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
