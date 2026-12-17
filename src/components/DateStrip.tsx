import { useEffect, useMemo, useRef } from 'react';
import { addDays, parseDateKey, todayKey, weekdayShort } from '../engines/dates';
import { cx } from './ui';

/** Horizontally scrolling strip of recent days, ending today. */
export function DateStrip({
  selected,
  onSelect,
  days = 28,
  marked,
}: {
  selected: string;
  onSelect: (date: string) => void;
  days?: number;
  /** Dates to show a small dot under (e.g. days with logs). */
  marked?: ReadonlySet<string>;
}) {
  const today = todayKey();
  const keys = useMemo(() => Array.from({ length: days }, (_, i) => addDays(today, i - days + 1)), [today, days]);
  const selectedRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    selectedRef.current?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }, [selected]);

  return (
    <div className="no-scrollbar -mx-4 flex snap-x gap-1.5 overflow-x-auto px-4 py-1" role="listbox" aria-label="Choose day">
      {keys.map((k) => {
        const isSel = k === selected;
        const isToday = k === today;
        return (
          <button
            key={k}
            ref={isSel ? selectedRef : undefined}
            type="button"
            role="option"
            aria-selected={isSel}
            aria-label={parseDateKey(k).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
            onClick={() => onSelect(k)}
            className={cx(
              'flex min-h-14 w-12 shrink-0 snap-center flex-col items-center justify-center rounded-2xl text-center transition active:scale-95',
              isSel ? 'bg-accent text-accent-ink btn-primary-glow' : 'card-surface bg-surface text-text',
              isToday && !isSel && 'ring-1 ring-accent/70',
            )}
          >
            <span className={cx('text-[11px] font-medium', isSel ? 'text-accent-ink/80' : 'text-muted')}>
              {weekdayShort(k)}
            </span>
            <span className="text-base font-bold tabular-nums">{parseDateKey(k).getDate()}</span>
            <span
              className={cx('mt-0.5 size-1 rounded-full', marked?.has(k) ? (isSel ? 'bg-accent-ink' : 'bg-accent') : 'bg-transparent')}
            />
          </button>
        );
      })}
    </div>
  );
}
