import { AlertTriangle, ChevronLeft, Footprints, Play, Settings2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useProfile, useStore } from '../../../app/StoreProvider';
import { Button, Card, cx, IconButton, Segmented } from '../../../components/ui';
import { findRunSession, RUN_YOGA_EXTRAS, runningSettings, targetsFor } from '../../../data/running';
import { formatDuration, totalSec } from '../../../engines/running';
import { persist } from '../../../firebase/repositories';
import { useCycles } from '../../../hooks/data';
import { gpsLabel, useGps } from '../../../hooks/gps';
import { useNow } from '../../../hooks/training';
import { newRunLog } from '../../../lib/runs';
import { speak, unlockVoice } from '../../../lib/voice';
import { isNative } from '../../../native/platform';
import type { RunMode, YogaSession } from '../../../types';
import { cycleSnapshot } from '../trainingActions';
import { YogaVideoSheet } from '../yoga/YogaVideoSheet';
import { RunSettingsSheet } from './RunSettingsSheet';
import { SegmentList, SessionBar } from './SessionBar';

/** Pre-run screen: what's planned, outdoor vs treadmill, voice, GPS warm-up, Start. */
export function RunSetup() {
  const store = useStore();
  const navigate = useNavigate();
  const { profile, saveProfile } = useProfile();
  const cycles = useCycles();
  const [params] = useSearchParams();
  const settings = runningSettings(profile);
  const targets = targetsFor(settings);
  const found = findRunSession(params.get('session'));
  const free = params.get('free') === '1';
  const [mode, setMode] = useState<RunMode>(settings.mode);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [yoga, setYoga] = useState<YogaSession | null>(null);
  const gps = useGps(mode === 'gps');
  const now = useNow(mode === 'gps', 1000);
  const gpsInfo = gpsLabel(gps, now);

  useEffect(() => {
    if (!found && !free) navigate('/train?tab=run', { replace: true });
  }, [found, free, navigate]);

  const start = () => {
    unlockVoice();
    if (mode !== settings.mode) saveProfile({ ...profile, running: { ...settings, mode } });
    const log = newRunLog({
      mode,
      programmeId: found?.programme.id,
      session: found?.session,
      cycle: cycleSnapshot(profile, cycles),
    });
    persist(store.workouts.save(log));
    if (settings.voice && !found) {
      speak(mode === 'gps' ? "Free run started. I'll call out each kilometre." : 'Treadmill run started.');
    }
  };

  const segments = found?.session.segments ?? [];

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col px-4" style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 16px)' }}>
      <header className="pt-safe flex items-center gap-1 pb-2">
        <IconButton label="Back" onClick={() => navigate('/train?tab=run')} className="mt-3 -ml-2">
          <ChevronLeft className="size-6" />
        </IconButton>
        <div className="min-w-0 flex-1 pt-3">
          <h1 className="truncate text-2xl font-extrabold tracking-tight">{found ? found.session.name : 'Free run'}</h1>
          {found && <p className="truncate text-sm text-muted">{found.programme.name} · week {found.session.week}</p>}
        </div>
        <IconButton label="Pace and voice settings" onClick={() => setSettingsOpen(true)} className="mt-3">
          <Settings2 className="size-5" />
        </IconButton>
      </header>

      <div className="flex flex-1 flex-col gap-4">
        {found ? (
          <Card>
            <div className="mb-3 flex items-baseline justify-between">
              <p className="text-sm text-muted">{found.session.summary}</p>
              <p className="shrink-0 pl-2 text-lg font-bold tabular-nums">{formatDuration(totalSec(segments))}</p>
            </div>
            <SessionBar segments={segments} className="mb-4" />
            <SegmentList segments={segments} targets={targets} />
            {!targets && (
              <button type="button" onClick={() => setSettingsOpen(true)} className="mt-3 min-h-11 text-left text-sm font-medium text-accent">
                Add a recent race time to get pace targets →
              </button>
            )}
          </Card>
        ) : (
          <Card className="flex items-center gap-3">
            <Footprints className="size-8 shrink-0 text-accent" aria-hidden="true" />
            <p className="text-sm text-muted">
              {mode === 'gps' ? 'No plan, just tracking. You’ll hear each kilometre with your split time.' : 'No plan, just a timer. Enter your distance from the treadmill when you finish.'}
            </p>
          </Card>
        )}

        <Segmented
          value={mode}
          onChange={setMode}
          options={[
            { value: 'gps', label: 'Outdoor (GPS)' },
            { value: 'treadmill', label: 'Treadmill' },
          ]}
        />

        {mode === 'gps' ? (
          <div className="flex flex-col gap-2">
            <p className={cx('flex items-center gap-2 text-sm font-medium', gpsInfo.good ? 'text-accent' : 'text-muted')}>
              <span className={cx('size-2.5 rounded-full', gpsInfo.good ? 'bg-accent' : 'animate-pulse bg-muted')} aria-hidden="true" />
              {gpsInfo.text}
            </p>
            {isNative ? (
              <p className="rounded-xl bg-surface-2/60 p-3 text-xs text-muted">
                GPS keeps tracking with the screen off. Pocket mode also dims the screen if you keep it awake.
              </p>
            ) : (
              <p className="flex items-start gap-2 rounded-xl bg-surface-2/60 p-3 text-xs text-muted">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-fat" aria-hidden="true" />
                Keep the screen on during your run. Web apps stop getting GPS when the phone locks. The app keeps the screen awake, and pocket mode turns it almost black to save battery.
              </p>
            )}
          </div>
        ) : (
          <p className="text-xs text-muted">Treadmill mode runs on time only. Enter the distance from the treadmill when you finish.</p>
        )}

        <p className="text-sm text-muted">
          Voice coaching is <span className="font-semibold text-text">{settings.voice ? settings.chattiness : 'off (beeps only)'}</span>.{' '}
          <button type="button" className="font-medium text-accent" onClick={() => setSettingsOpen(true)}>
            Change
          </button>
        </p>

        {RUN_YOGA_EXTRAS[0] && (
          <button type="button" onClick={() => setYoga(RUN_YOGA_EXTRAS[0]!)} className="min-h-11 text-left text-sm font-medium text-accent">
            Warm up first with 7-minute pre-run yoga →
          </button>
        )}
      </div>

      <Button block className="mt-4 min-h-14 text-lg" onClick={start} disabled={mode === 'gps' && (gps.state === 'denied' || gps.state === 'unsupported')}>
        <Play className="size-5" aria-hidden="true" /> Start
      </Button>
      {mode === 'gps' && gps.state === 'denied' && (
        <p className="mt-2 text-center text-xs text-danger">Location is blocked for this site. Allow it in Chrome’s site settings, or use treadmill mode.</p>
      )}

      {settingsOpen && <RunSettingsSheet onClose={() => setSettingsOpen(false)} />}
      {yoga && <YogaVideoSheet session={yoga} onClose={() => setYoga(null)} />}
    </div>
  );
}
