import { Footprints, Play, Timer } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ScreenHeader } from '../../components/AppShell';
import { Button, Card, Segmented } from '../../components/ui';
import { formatDuration, formatKm } from '../../engines/running';
import { useActiveWorkout } from '../../hooks/training';
import { unlockAudio } from '../../lib/audio';
import { activeRoute, movingSecAt } from '../../lib/runs';
import { IntervalTimerSheet } from './IntervalTimerSheet';
import { RunningSection } from './running/RunningSection';
import { StrengthSection } from './StrengthSection';
import { YogaSection } from './yoga/YogaSection';

type Tab = 'strength' | 'run' | 'yoga';

export default function TrainScreen() {
  const navigate = useNavigate();
  const active = useActiveWorkout();
  const [params, setParams] = useSearchParams();
  const [timerOpen, setTimerOpen] = useState(false);
  const raw = params.get('tab');
  const tab: Tab = raw === 'run' || raw === 'yoga' ? raw : 'strength';

  return (
    <div className="flex flex-col gap-4">
      <ScreenHeader
        title="Train"
        actions={
          <Button variant="ghost" className="min-h-11 px-3" onClick={() => setTimerOpen(true)} aria-label="Interval timer">
            <Timer className="size-5" aria-hidden="true" />
          </Button>
        }
      />

      <Segmented
        value={tab}
        onChange={(t) => setParams(t === 'strength' ? {} : { tab: t }, { replace: true })}
        options={[
          { value: 'strength', label: 'Strength' },
          { value: 'run', label: 'Running' },
          { value: 'yoga', label: 'Yoga' },
        ]}
      />

      {active && (
        <Card className="border-accent/60">
          <p className="text-xs font-semibold tracking-wide text-accent uppercase">
            {active.kind === 'run' ? (active.run?.pausedAt ? 'Run paused' : 'Run in progress') : 'In progress'}
          </p>
          <p className="text-lg font-bold">{active.name}</p>
          <p className="mb-3 text-sm text-muted">
            {active.kind === 'run' && active.run
              ? `${formatDuration(movingSecAt(active, Date.now()))}${active.run.distanceM > 0 ? ` · ${formatKm(active.run.distanceM)}` : ''}`
              : `Started ${new Date(active.startedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`}
          </p>
          <Button
            block
            onClick={() => {
              unlockAudio();
              navigate(activeRoute(active));
            }}
          >
            {active.kind === 'run' ? <Footprints className="size-4" aria-hidden="true" /> : <Play className="size-4" aria-hidden="true" />}
            {active.kind === 'run' ? 'Back to run' : 'Resume workout'}
          </Button>
        </Card>
      )}

      {tab === 'strength' && <StrengthSection active={active} />}
      {tab === 'run' && <RunningSection active={active} />}
      {tab === 'yoga' && <YogaSection />}

      <IntervalTimerSheet open={timerOpen} onClose={() => setTimerOpen(false)} />
    </div>
  );
}
