import { Check } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card, SectionTitle, cx } from '../../components/ui';
import type { DailyLog, HabitConfig } from '../../types';

export function HabitsCard({
  habits,
  log,
  update,
}: {
  habits: HabitConfig[];
  log: DailyLog;
  update: (fn: (l: DailyLog) => DailyLog) => void;
}) {
  const done = habits.filter((h) => log.habits[h.id]).length;
  return (
    <Card>
      <SectionTitle
        action={
          <span className="text-sm font-semibold tabular-nums text-muted">
            {done}/{habits.length}
          </span>
        }
      >
        Habits
      </SectionTitle>
      {habits.length === 0 ? (
        <p className="text-sm text-muted">
          No habits set up.{' '}
          <Link to="/settings" className="text-accent underline">
            Add some in Settings
          </Link>
          .
        </p>
      ) : (
        <ul className="flex flex-col gap-1">
          {habits.map((h) => {
            const checked = Boolean(log.habits[h.id]);
            return (
              <li key={h.id}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  onClick={() => update((l) => ({ ...l, habits: { ...l.habits, [h.id]: !checked } }))}
                  className="flex min-h-12 w-full items-center gap-3 rounded-xl px-2 text-left transition hover:bg-surface-2/60 active:scale-[0.99]"
                >
                  <span
                    className={cx(
                      'flex size-7 shrink-0 items-center justify-center rounded-lg border-2 transition',
                      checked ? 'border-accent bg-accent text-accent-ink' : 'border-border',
                    )}
                  >
                    {checked && <Check className="size-4" strokeWidth={3} aria-hidden="true" />}
                  </span>
                  <span className={cx('flex-1', checked && 'text-muted line-through')}>{h.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
