import { Pause, Play, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { BottomSheet } from '../../components/BottomSheet';
import { NumInput } from '../../components/NumInput';
import { Button, Segmented } from '../../components/ui';
import { amrap, beepsCrossed, countdown, emom, formatClock } from '../../engines/timers';
import { useNow, useWakeLock } from '../../hooks/training';
import { countdownCue, unlockAudio } from '../../lib/audio';

type Mode = 'emom' | 'amrap' | 'countdown';

interface Running {
  startedAt: number;
  /** Elapsed time banked before the latest resume (pause support). */
  bankedMs: number;
  paused: boolean;
}

export function IntervalTimerSheet({
  open,
  onClose,
  preset,
}: {
  open: boolean;
  onClose: () => void;
  preset?: { mode: 'emom' | 'amrap'; minutes: number; description?: string };
}) {
  const [mode, setMode] = useState<Mode>(preset?.mode ?? 'emom');
  const [minutes, setMinutes] = useState<number | undefined>(preset?.minutes ?? 10);
  const [intervalSec, setIntervalSec] = useState<number | undefined>(60);
  const [running, setRunning] = useState<Running | null>(null);
  const [rounds, setRounds] = useState(0);

  useEffect(() => {
    if (preset) {
      setMode(preset.mode);
      setMinutes(preset.minutes);
    }
  }, [preset]);

  useWakeLock(open && running !== null && !running.paused);
  const now = useNow(open && running !== null && !running.paused, 200);

  const totalSec = (minutes ?? 0) * 60;
  const interval = Math.max(5, intervalSec ?? 60);
  const elapsedMs = running ? running.bankedMs + (running.paused ? 0 : now - running.startedAt) : 0;
  const virtualStart = now - elapsedMs;

  let big = formatClock(totalSec * 1000);
  let sub = '';
  let cueMs = Infinity;
  let finished = false;
  if (running) {
    if (mode === 'emom') {
      const totalRounds = Math.max(1, Math.floor(totalSec / interval));
      const s = emom(virtualStart, interval, totalRounds, now);
      big = formatClock(s.roundRemainingMs);
      sub = `Round ${s.round} of ${s.totalRounds}`;
      cueMs = s.roundRemainingMs;
      finished = s.done;
    } else if (mode === 'amrap') {
      const s = amrap(virtualStart, totalSec, now);
      big = formatClock(s.remainingMs);
      sub = `${rounds} round${rounds === 1 ? '' : 's'} logged`;
      cueMs = s.remainingMs;
      finished = s.done;
    } else {
      const s = countdown(virtualStart + totalSec * 1000, now);
      big = formatClock(s.remainingMs);
      cueMs = s.remainingMs;
      finished = s.done;
    }
  }

  const prevCue = useRef(cueMs);
  useEffect(() => {
    if (running && !running.paused) {
      // EMOM cue resets each round (jumps back up), so only compare decreasing values.
      if (cueMs < prevCue.current) for (const m of beepsCrossed(prevCue.current, cueMs)) countdownCue(m);
    }
    prevCue.current = cueMs;
  }, [cueMs, running]);

  const start = () => {
    unlockAudio();
    setRounds(0);
    setRunning({ startedAt: Date.now(), bankedMs: 0, paused: false });
  };
  const togglePause = () =>
    setRunning((r) =>
      r ? (r.paused ? { ...r, startedAt: Date.now(), paused: false } : { ...r, bankedMs: r.bankedMs + Date.now() - r.startedAt, paused: true }) : r,
    );
  const reset = () => setRunning(null);

  return (
    <BottomSheet open={open} onClose={onClose} title="Interval timer">
      <div className="flex flex-col gap-4">
        {preset?.description && <p className="rounded-xl bg-surface-2 p-3 text-sm">{preset.description}</p>}
        {!running && (
          <>
            <Segmented
              value={mode}
              onChange={setMode}
              options={[
                { value: 'emom', label: 'EMOM' },
                { value: 'amrap', label: 'AMRAP' },
                { value: 'countdown', label: 'Countdown' },
              ]}
            />
            <div className="grid grid-cols-2 gap-3">
              <NumInput label="Total time" unit="min" decimal={false} value={minutes} onValue={setMinutes} />
              {mode === 'emom' && <NumInput label="Every" unit="sec" decimal={false} value={intervalSec} onValue={setIntervalSec} />}
            </div>
            <p className="text-xs text-muted">
              {mode === 'emom'
                ? 'Start a set at the top of every interval; rest for whatever time is left.'
                : mode === 'amrap'
                  ? 'Complete as many rounds as you can before time runs out.'
                  : 'A simple countdown with 3-2-1 beeps.'}{' '}
              Beeps play over your music.
            </p>
          </>
        )}

        <div className="flex flex-col items-center rounded-3xl bg-surface-2/60 py-6">
          <p className={`text-6xl font-extrabold tabular-nums ${finished ? 'text-accent' : ''}`}>{finished ? 'Done' : big}</p>
          {sub && <p className="mt-1 text-sm font-medium text-muted">{sub}</p>}
        </div>

        {running ? (
          <div className="flex gap-2">
            <Button variant="secondary" onClick={reset} aria-label="Reset timer">
              <RotateCcw className="size-5" aria-hidden="true" />
            </Button>
            {mode === 'amrap' && !finished && (
              <Button variant="secondary" className="flex-1" onClick={() => setRounds((r) => r + 1)}>
                + Round
              </Button>
            )}
            {!finished && (
              <Button className="flex-1" onClick={togglePause}>
                {running.paused ? <Play className="size-5" aria-hidden="true" /> : <Pause className="size-5" aria-hidden="true" />}
                {running.paused ? 'Resume' : 'Pause'}
              </Button>
            )}
          </div>
        ) : (
          <Button block onClick={start} disabled={!minutes}>
            <Play className="size-5" aria-hidden="true" /> Start
          </Button>
        )}
      </div>
    </BottomSheet>
  );
}
