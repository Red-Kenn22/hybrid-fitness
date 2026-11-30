import { CheckCircle2, ChevronRight, Footprints, HeartPulse, ListPlus, Play, Settings2, Trash2, Watch } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useProfile, useStore } from '../../../app/StoreProvider';
import { BottomSheet } from '../../../components/BottomSheet';
import { Button, Card, Chip, cx, EmptyState, SectionTitle, Spinner } from '../../../components/ui';
import { getRunProgramme, RUN_PROGRAMMES, runningSettings, targetsFor } from '../../../data/running';
import { formatUK, relativeDayLabel, todayKey } from '../../../engines/dates';
import { formatDuration, formatKm, formatPace, splitPaces, totalSec } from '../../../engines/running';
import { persist } from '../../../firebase/repositories';
import { useRecentWorkouts } from '../../../hooks/training';
import { avgPace } from '../../../lib/runs';
import { forgetImportedRun } from '../../../native/health';
import type { WorkoutLog } from '../../../types';
import { LogRunSheet } from './LogRunSheet';
import { RouteSketch } from './RouteSketch';
import { RunSettingsSheet } from './RunSettingsSheet';
import { SegmentList, SessionBar } from './SessionBar';

/** Running tab of Train: plan card, free/treadmill run, manual log, history. */
export function RunningSection({ active }: { active: WorkoutLog | null | undefined }) {
  const navigate = useNavigate();
  const { profile, saveProfile } = useProfile();
  const settings = runningSettings(profile);
  const targets = targetsFor(settings);
  const recent = useRecentWorkouts(40);
  const [params, setParams] = useSearchParams();
  const [plansOpen, setPlansOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [viewing, setViewing] = useState<WorkoutLog | null>(null);
  const [pick, setPick] = useState<number | null>(null);

  const plan = settings.plan;
  const programme = getRunProgramme(plan?.programmeId);
  const finished = programme && plan ? plan.nextIndex >= programme.sessions.length : false;
  const idx = programme && plan ? Math.min(pick ?? plan.nextIndex, programme.sessions.length - 1) : 0;
  const session = programme?.sessions[idx];
  const weekSessions = programme && session ? programme.sessions.map((s, i) => ({ s, i })).filter(({ s }) => s.week === session.week) : [];
  const runs = (recent ?? []).filter((w) => w.kind === 'run' && w.status === 'completed');
  const justDone = runs.find((w) => w.id === params.get('done'));

  const choosePlan = (id: string) => {
    setPick(null);
    saveProfile({ ...profile, running: { ...settings, plan: { programmeId: id, startedOn: todayKey(), nextIndex: 0 } } });
    setPlansOpen(false);
  };

  return (
    <div className="flex flex-col gap-4">
      {justDone?.run && (
        <Card className="border-accent/50 bg-accent/10">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-bold">Run saved 🏃</p>
              <p className="text-sm text-muted">
                {justDone.name} · {formatDuration(justDone.run.movingSec)}
                {justDone.run.distanceM > 0 && ` · ${formatKm(justDone.run.distanceM)} · ${formatPace(avgPace(justDone))} /km`}
              </p>
            </div>
            <Button variant="ghost" className="min-h-9 px-2 text-sm" onClick={() => setParams({ tab: 'run' }, { replace: true })}>
              Dismiss
            </Button>
          </div>
        </Card>
      )}

      {active ? null : programme && session && !finished ? (
        <Card>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold tracking-wide text-muted uppercase">
                {programme.name} · week {session.week} of {programme.weeks}
              </p>
              <p className="text-xl font-extrabold">{session.name}</p>
              <p className="text-sm text-muted">{session.summary}</p>
            </div>
            <Button variant="ghost" className="min-h-9 shrink-0 px-2 text-sm" onClick={() => setPlansOpen(true)}>
              Change
            </Button>
          </div>
          <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Sessions this week">
            {weekSessions.map(({ s, i }, k) => (
              <Chip key={s.id} selected={i === idx} className="min-h-9 shrink-0 px-3" onClick={() => setPick(i)}>
                {i < (plan?.nextIndex ?? 0) && <CheckCircle2 className="size-3.5" aria-label="done" />}
                Run {k + 1}
              </Chip>
            ))}
          </div>
          <SessionBar segments={session.segments} className="mt-3" />
          <details className="mt-3">
            <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium text-muted">
              {session.segments.length} blocks · {formatDuration(totalSec(session.segments))}
            </summary>
            <SegmentList segments={session.segments} targets={targets} />
          </details>
          <Button block className="mt-3" onClick={() => navigate(`/train/run?session=${session.id}`)}>
            <Play className="size-4" aria-hidden="true" /> Start {session.name}
          </Button>
        </Card>
      ) : (
        <Card className="text-center">
          <Footprints className="mx-auto mb-2 size-8 text-accent" aria-hidden="true" />
          <p className="font-bold">{finished ? `${programme?.name} complete 🎉` : 'Pick a running plan'}</p>
          <p className="mb-3 text-sm text-muted">
            {finished ? 'Choose your next plan, or keep logging free runs.' : 'Zero to 5k, 5k improver, 10k or half marathon, with voice coaching through every session.'}
          </p>
          <Button block onClick={() => setPlansOpen(true)}>
            Browse plans
          </Button>
        </Card>
      )}

      {!active && (
        <div className="grid grid-cols-3 gap-2">
          <Button variant="secondary" className="flex-col gap-0.5 py-2 text-xs" onClick={() => navigate('/train/run?free=1')}>
            <Play className="size-5" aria-hidden="true" /> Free run
          </Button>
          <Button variant="secondary" className="flex-col gap-0.5 py-2 text-xs" onClick={() => setLogOpen(true)}>
            <ListPlus className="size-5" aria-hidden="true" /> Log a run
          </Button>
          <Button variant="secondary" className="flex-col gap-0.5 py-2 text-xs" onClick={() => setSettingsOpen(true)}>
            <Settings2 className="size-5" aria-hidden="true" /> Pace & voice
          </Button>
        </div>
      )}

      <Card className="p-0">
        <div className="px-4 pt-4">
          <SectionTitle>Recent runs</SectionTitle>
        </div>
        {recent === null ? (
          <Spinner />
        ) : runs.length === 0 ? (
          <EmptyState title="No runs yet">Finished runs appear here with distance, pace and splits.</EmptyState>
        ) : (
          <ul className="divide-y divide-border/60">
            {runs.map((w) => (
              <li key={w.id}>
                <button type="button" onClick={() => setViewing(w)} className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left hover:bg-surface-2/50">
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 truncate font-medium">
                      {w.run?.imported && <Watch className="size-4 shrink-0 text-muted" aria-label="From your watch" />}
                      {w.name}
                    </span>
                    <span className="block text-xs text-muted">
                      {relativeDayLabel(w.date)} · {formatDuration(w.run?.movingSec ?? 0)}
                      {w.run && w.run.distanceM > 0 && ` · ${formatKm(w.run.distanceM)} · ${formatPace(avgPace(w))} /km`}
                    </span>
                  </span>
                  <ChevronRight className="size-5 text-muted" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {plansOpen && (
        <BottomSheet open onClose={() => setPlansOpen(false)} title="Running plans">
          <ul className="flex flex-col gap-2 pb-2">
            {RUN_PROGRAMMES.map((p) => {
              const current = p.id === plan?.programmeId;
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => (current ? setPlansOpen(false) : choosePlan(p.id))}
                    className={cx('w-full rounded-2xl border p-4 text-left transition active:scale-[0.99]', current ? 'border-accent bg-accent/10' : 'border-border/60 bg-surface-2/40')}
                  >
                    <p className="flex items-center justify-between gap-2 font-bold">
                      {p.name}
                      <span className="text-xs font-medium text-muted">
                        {p.weeks} wks · {p.sessionsPerWeek}/wk
                      </span>
                    </p>
                    <p className="mt-1 text-sm text-muted">{p.summary}</p>
                    <p className="mt-2 text-xs font-medium text-accent">{current ? 'Current plan' : p.level === 'beginner' ? 'Beginner' : 'Intermediate'}</p>
                  </button>
                </li>
              );
            })}
          </ul>
          {plan && (
            <Button
              variant="ghost"
              block
              onClick={() => {
                const { plan: _drop, ...rest } = settings;
                saveProfile({ ...profile, running: rest });
                setPlansOpen(false);
              }}
            >
              Stop following a plan
            </Button>
          )}
        </BottomSheet>
      )}
      {settingsOpen && <RunSettingsSheet onClose={() => setSettingsOpen(false)} />}
      {logOpen && <LogRunSheet onClose={() => setLogOpen(false)} />}
      {viewing && <RunDetailSheet run={viewing} onClose={() => setViewing(null)} />}
    </div>
  );
}

function RunDetailSheet({ run: w, onClose }: { run: WorkoutLog; onClose: () => void }) {
  const store = useStore();
  const [confirm, setConfirm] = useState(false);
  const run = w.run;
  if (!run) return null;
  const splits = splitPaces(run.splits);
  return (
    <BottomSheet
      open
      onClose={onClose}
      title={w.name}
      footer={
        confirm ? (
          <Button
            variant="danger"
            block
            onClick={() => {
              persist(store.workouts.remove(w.id));
              if (w.run?.imported) forgetImportedRun(w.id);
              onClose();
            }}
          >
            Delete this run permanently
          </Button>
        ) : (
          <Button variant="ghost" block onClick={() => setConfirm(true)}>
            <Trash2 className="size-4" aria-hidden="true" /> Delete run
          </Button>
        )
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-sm text-muted">
          {formatUK(w.date)}
          {run.imported ? ` · from ${run.imported.app ?? 'Health Connect'}` : run.manual ? ' · logged manually' : run.mode === 'treadmill' ? ' · treadmill' : ''}
          {w.cyclePhase ? ` · ${w.cyclePhase} phase` : ''}
        </p>
        <dl className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-surface-2/60 py-2">
            <dt className="text-xs text-muted">Time</dt>
            <dd className="font-bold tabular-nums">{formatDuration(run.movingSec)}</dd>
          </div>
          <div className="rounded-xl bg-surface-2/60 py-2">
            <dt className="text-xs text-muted">Distance</dt>
            <dd className="font-bold tabular-nums">{run.distanceM > 0 ? formatKm(run.distanceM) : '—'}</dd>
          </div>
          <div className="rounded-xl bg-surface-2/60 py-2">
            <dt className="text-xs text-muted">Avg pace</dt>
            <dd className="font-bold tabular-nums">{formatPace(avgPace(w))}</dd>
          </div>
        </dl>
        {run.avgHr && (
          <p className="flex items-center gap-1.5 text-sm">
            <HeartPulse className="size-4 text-muted" aria-hidden="true" /> Heart rate: <span className="font-semibold tabular-nums">avg {run.avgHr} · max {run.maxHr} bpm</span>
          </p>
        )}
        {run.rpe && <p className="text-sm">Effort: <span className="font-semibold">RPE {run.rpe}/10</span></p>}
        {run.route && run.route.length >= 4 && <RouteSketch route={run.route} className="mx-auto aspect-square w-48 rounded-2xl bg-surface-2/50 p-2" />}
        {splits.length > 0 && (
          <ul className="grid grid-cols-3 gap-1 text-sm tabular-nums">
            {splits.map((s) => (
              <li key={s.km} className="rounded-lg bg-surface-2/60 px-2 py-1">
                <span className="text-muted">km {s.km}</span> <span className="font-semibold">{formatPace(s.sec)}</span>
              </li>
            ))}
          </ul>
        )}
        {w.note && <p className="rounded-xl bg-surface-2/50 p-3 text-sm">{w.note}</p>}
      </div>
    </BottomSheet>
  );
}
