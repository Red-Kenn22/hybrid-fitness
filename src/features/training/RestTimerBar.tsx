import { Minus, Plus, SkipForward, Timer } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { IconButton } from '../../components/ui';
import { beepsCrossed, countdown, formatClock } from '../../engines/timers';
import { useNow } from '../../hooks/training';
import { countdownCue } from '../../lib/audio';

export interface RestState {
  endsAt: number;
  totalMs: number;
}

/** Floating rest countdown. Time comes from timestamps, so it's right even after the screen locks. */
export function RestTimerBar({
  rest,
  onChange,
  onDone,
}: {
  rest: RestState;
  onChange: (rest: RestState | null) => void;
  onDone: () => void;
}) {
  const now = useNow(true, 200);
  const { remainingMs, done } = countdown(rest.endsAt, now);
  const prev = useRef(remainingMs);

  useEffect(() => {
    for (const mark of beepsCrossed(prev.current, remainingMs)) countdownCue(mark);
    prev.current = remainingMs;
    if (done) {
      const id = window.setTimeout(onDone, 1200);
      return () => window.clearTimeout(id);
    }
  }, [remainingMs, done, onDone]);

  const pct = rest.totalMs > 0 ? remainingMs / rest.totalMs : 0;
  const adjust = (deltaMs: number) => {
    const endsAt = Math.max(Date.now() + 1000, rest.endsAt + deltaMs);
    onChange({ endsAt, totalMs: Math.max(rest.totalMs + deltaMs, endsAt - Date.now()) });
  };

  return (
    <div
      role="timer"
      aria-live="off"
      aria-label={`Rest ${formatClock(remainingMs)} remaining`}
      className="fixed inset-x-3 z-40 mx-auto max-w-md overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl"
      style={{ bottom: 'calc(5.25rem + env(safe-area-inset-bottom))' }}
    >
      <div className="absolute inset-y-0 left-0 bg-accent/15 transition-[width] duration-200" style={{ width: `${pct * 100}%` }} aria-hidden="true" />
      <div className="relative flex items-center gap-1 px-2 py-1.5">
        <Timer className="ml-1 size-5 text-accent" aria-hidden="true" />
        <span className="ml-1 flex-1 text-2xl font-extrabold tabular-nums">{done ? 'Go!' : formatClock(remainingMs)}</span>
        <IconButton label="Take 15 seconds off" onClick={() => adjust(-15_000)}>
          <Minus className="size-5" />
        </IconButton>
        <IconButton label="Add 15 seconds" onClick={() => adjust(15_000)}>
          <Plus className="size-5" />
        </IconButton>
        <IconButton label="Skip rest" onClick={() => onChange(null)}>
          <SkipForward className="size-5" />
        </IconButton>
      </div>
    </div>
  );
}
