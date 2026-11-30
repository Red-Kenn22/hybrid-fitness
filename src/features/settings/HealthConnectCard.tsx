import { HeartPulse, RefreshCw, Watch } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useProfile, useStore } from '../../app/StoreProvider';
import { Button, Card, SectionTitle } from '../../components/ui';
import { useCycles } from '../../hooks/data';
import {
  connectHealth,
  disconnectHealth,
  HEALTH_EVENT,
  healthAvailability,
  healthState,
  openHealthSettings,
  syncHealth,
  type Availability,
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
    const onSync = () => setState(healthState());
    window.addEventListener(HEALTH_EVENT, onSync);
    return () => window.removeEventListener(HEALTH_EVENT, onSync);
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
      const granted = await connectHealth();
      if (!granted.length) return 'No access was given. You can allow it any time in Health Connect.';
      const r = await syncHealth(store, { profile, cycles, days: 30 });
      return `Connected. ${r.days} day${r.days === 1 ? '' : 's'} and ${r.runs} run${r.runs === 1 ? '' : 's'} brought in.`;
    });

  const sync = () =>
    run(async () => {
      await syncHealth(store, { profile, cycles });
      return null;
    });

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
          <Button block onClick={() => void sync()} disabled={busy}>
            <RefreshCw className={`size-4 ${busy ? 'animate-spin' : ''}`} aria-hidden="true" /> {busy ? 'Syncing…' : 'Sync now'}
          </Button>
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
