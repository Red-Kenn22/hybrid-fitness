import { AlertTriangle, CheckCircle2, Circle, HeartPulse, RefreshCw, Watch } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useProfile, useStore } from '../../app/StoreProvider';
import { Button, Card, SectionTitle } from '../../components/ui';
import { useCycles } from '../../hooks/data';
import {
  checkHealthPermissions,
  connectHealth,
  disconnectHealth,
  HEALTH_EVENT,
  healthAvailability,
  healthState,
  openHealthSettings,
  syncHealth,
  type Availability,
  type HealthDiagnostics,
  type HealthState,
} from '../../native/health';
import { isNative } from '../../native/platform';

const ago = (t: number) => {
  const min = Math.round((Date.now() - t) / 60_000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} h ago`;
  return new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
};

const METRIC_ROWS: {
  key: keyof NonNullable<HealthDiagnostics['metrics']>;
  label: string;
  unit: (n: number) => string;
  required: readonly string[];
}[] = [
  { key: 'steps', label: 'Steps', unit: (n) => `${n}d`, required: ['steps'] },
  { key: 'sleep', label: 'Sleep', unit: (n) => `${n} ${n === 1 ? 'night' : 'nights'}`, required: ['sleep'] },
  { key: 'restingHeartRate', label: 'Resting HR', unit: (n) => `${n}d`, required: ['restingHeartRate'] },
  { key: 'weight', label: 'Weight', unit: (n) => `${n}d`, required: ['weight'] },
  { key: 'workouts', label: 'Runs', unit: (n) => `${n}`, required: ['workouts', 'distance', 'calories'] },
];

/** Android app: connect Health Connect (Pixel Watch etc.). Website: explains where it lives. */
export function HealthConnectCard() {
  const store = useStore();
  const { profile } = useProfile();
  const cycles = useCycles();
  const [state, setState] = useState<HealthState>(healthState);
  const [avail, setAvail] = useState<Availability | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isNative) return;
    void healthAvailability().then(setAvail);
    const refreshPerms = () => {
      if (healthState().connected) void checkHealthPermissions().catch(() => {});
    };
    refreshPerms();
    const onSync = () => setState(healthState());
    const onVis = () => {
      if (document.visibilityState === 'visible') refreshPerms();
    };
    window.addEventListener(HEALTH_EVENT, onSync);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener(HEALTH_EVENT, onSync);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  if (!isNative) {
    return (
      <Card className="flex flex-col gap-2">
        <SectionTitle>Watch &amp; Health Connect</SectionTitle>
        <p className="flex items-start gap-2 text-sm text-muted">
          <Watch className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
          In the Android app you can connect Health Connect to bring in steps, sleep, resting heart rate, weight and runs from your watch.
        </p>
      </Card>
    );
  }

  const run = async (fn: () => Promise<string | null>) => {
    setBusy(true);
    setMessage(null);
    try {
      setMessage(await fn());
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
      setState(healthState());
    }
  };

  const connect = () =>
    run(async () => {
      const { granted } = await connectHealth();
      if (!granted.length) return 'No access was given. You can allow it any time in Health Connect.';
      const r = await syncHealth(store, { profile, cycles, days: 30 });
      return `Connected. ${r.days} day${r.days === 1 ? '' : 's'} and ${r.runs} run${r.runs === 1 ? '' : 's'} brought in.`;
    });

  const grantMissing = () =>
    run(async () => {
      const { denied } = await connectHealth();
      const r = await syncHealth(store, { profile, cycles, days: 30 });
      if (denied.length) return 'Some permissions are still off — you can toggle them in Health Connect → App permissions → Hybrid.';
      return `Permissions updated. ${r.days} day${r.days === 1 ? '' : 's'} and ${r.runs} run${r.runs === 1 ? '' : 's'} brought in.`;
    });

  const sync = () =>
    run(async () => {
      await syncHealth(store, { profile, cycles });
      return null;
    });

  const diag = state.diagnostics;
  const metrics = diag?.metrics;
  const deniedSet = new Set(diag?.denied ?? []);
  const hasMissingPerms = (diag?.denied.length ?? 0) > 0;
  const metricErrors = metrics
    ? METRIC_ROWS.map((r) => ({ label: r.label, error: metrics[r.key].error })).filter(
        (x): x is { label: string; error: string } => Boolean(x.error),
      )
    : [];
  const sleepEmptyHint =
    Boolean(state.lastSync) &&
    metrics !== undefined &&
    !deniedSet.has('sleep') &&
    !metrics.sleep.error &&
    metrics.sleep.count === 0 &&
    metrics.steps.count > 0;

  return (
    <Card className="flex flex-col gap-3">
      <SectionTitle>Watch &amp; Health Connect</SectionTitle>
      {avail && !avail.ok ? (
        <p className="text-sm text-muted">{avail.reason}</p>
      ) : !state.connected ? (
        <>
          <p className="flex items-start gap-2 text-sm text-muted">
            <HeartPulse className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
            Bring in steps, sleep, resting heart rate, weight and runs from your Pixel Watch (or any app that writes to Health Connect). Read-only: Hybrid doesn’t change your health data.
          </p>
          <Button block onClick={() => void connect()} disabled={busy || !avail}>
            {busy ? 'Connecting…' : 'Connect Health Connect'}
          </Button>
        </>
      ) : (
        <>
          <p className="text-sm text-muted" role="status">
            {state.lastSync ? `Last synced ${ago(state.lastSync)}` : 'Not synced yet'}
            {state.lastResult ? ` · ${state.lastResult}` : ''}. Syncs when you open the app.
          </p>
          {diag && (
            <div className="grid grid-cols-2 gap-1.5">
              {METRIC_ROWS.map((row) => {
                const m = metrics?.[row.key];
                const missing = row.required.some((p) => deniedSet.has(p));
                const errored = Boolean(m?.error);
                const statusText = missing
                  ? 'Permission off'
                  : errored
                    ? 'Read error'
                    : m
                      ? m.count > 0
                        ? row.unit(m.count)
                        : 'No data yet'
                      : 'Allowed';
                return (
                  <div
                    key={row.key}
                    className={`flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-xs last:odd:col-span-2 ${
                      missing || errored ? 'bg-kcal/10 text-kcal' : 'bg-surface-2 text-ink'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 font-medium">
                      {missing || errored ? (
                        <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
                      ) : !m || m.count > 0 ? (
                        <CheckCircle2 className="size-3.5 shrink-0 text-accent" aria-hidden="true" />
                      ) : (
                        <Circle className="size-3.5 shrink-0 text-muted" aria-hidden="true" />
                      )}
                      {row.label}
                    </span>
                    <span className={`tabular-nums ${missing || errored ? 'font-medium' : 'text-muted'}`}>{statusText}</span>
                  </div>
                );
              })}
            </div>
          )}
          {sleepEmptyHint && (
            <p className="text-xs text-muted">
              Sleep access is on, but Health Connect returned no sleep nights yet. Open Fitbit / your watch app to sync, and check it has permission to write Sleep to Health Connect.
            </p>
          )}
          {metricErrors.length > 0 && (
            <p className="text-xs text-kcal">
              {metricErrors.map((e) => `${e.label}: ${e.error}`).join(' · ')}
            </p>
          )}
          <Button block onClick={() => void sync()} disabled={busy}>
            <RefreshCw className={`size-4 ${busy ? 'animate-spin' : ''}`} aria-hidden="true" /> {busy ? 'Syncing…' : 'Sync now'}
          </Button>
          {hasMissingPerms && (
            <Button block variant="secondary" onClick={() => void grantMissing()} disabled={busy}>
              Grant missing permissions
            </Button>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={() => void openHealthSettings()}>
              Permissions
            </Button>
            <Button variant="secondary" onClick={() => disconnectHealth()}>
              Stop syncing
            </Button>
          </div>
          <p className="text-xs text-muted">Weight from your scale only fills days you haven’t weighed in yourself. Steps you type in take priority over the watch.</p>
        </>
      )}
      {message && (
        <p className="text-sm" role="status">
          {message}
        </p>
      )}
    </Card>
  );
}
