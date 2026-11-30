import { HeartPulse, Moon, Watch } from 'lucide-react';
import { useProfile } from '../../app/StoreProvider';
import { Card } from '../../components/ui';
import { getCycleStatus } from '../../engines/cycle';
import { addDays } from '../../engines/dates';
import { fmtSleep, readiness } from '../../engines/healthSync';
import { useCycles, useLogRange } from '../../hooks/data';

const clock = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '');

/**
 * Last night's sleep and this morning's resting heart rate from the watch, with a simple
 * "easier day?" cue. Only shown once Health Connect has brought in some data.
 */
export function RecoveryCard({ date }: { date: string }) {
  const { profile } = useProfile();
  const cycles = useCycles();
  const logs = useLogRange(addDays(date, -14), date);
  if (!logs?.some((l) => l.health)) return null;

  const cyclePhase =
    profile.cycleSettings.enabled && cycles?.length ? getCycleStatus(date, cycles, profile.cycleSettings)?.phase : undefined;
  const r = readiness(logs, date, { cyclePhase });
  const h = logs.find((l) => l.date === date)?.health;

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-start gap-3">
        <span
          className={`mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-full ${r.tone === 'easy' ? 'bg-kcal/15 text-kcal' : r.tone === 'good' ? 'bg-accent/15 text-accent' : 'bg-surface-2 text-muted'}`}
          aria-hidden="true"
        >
          <Watch className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="font-semibold">{r.title}</p>
          <p className="text-sm text-muted">{r.detail}</p>
        </div>
      </div>
      {(h?.sleepMin !== undefined || h?.restingHr !== undefined) && (
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-surface-2 px-3 py-2">
            <p className="flex items-center gap-1.5 text-xs text-muted">
              <Moon className="size-3.5" aria-hidden="true" /> Sleep
            </p>
            <p className="text-lg font-semibold tabular-nums">{h?.sleepMin !== undefined ? fmtSleep(h.sleepMin) : '—'}</p>
            {h?.sleepStart && h.sleepEnd && (
              <p className="text-xs text-muted tabular-nums">
                {clock(h.sleepStart)}–{clock(h.sleepEnd)}
              </p>
            )}
          </div>
          <div className="rounded-xl bg-surface-2 px-3 py-2">
            <p className="flex items-center gap-1.5 text-xs text-muted">
              <HeartPulse className="size-3.5" aria-hidden="true" /> Resting HR
            </p>
            <p className="text-lg font-semibold tabular-nums">
              {h?.restingHr ?? '—'}
              {h?.restingHr !== undefined && <span className="text-sm font-normal text-muted"> bpm</span>}
            </p>
            {r.baselineHr !== undefined && <p className="text-xs text-muted tabular-nums">Usual {r.baselineHr} bpm</p>}
          </div>
        </div>
      )}
    </Card>
  );
}
