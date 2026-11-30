import { ChevronDown, Moon, Pause, Play, SkipForward, Square } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useProfile, useStore } from '../../../app/StoreProvider';
import { Button, cx, IconButton } from '../../../components/ui';
import { findRunSession, runningSettings, targetsFor } from '../../../data/running';
import {
  addFix,
  cuesBetween,
  cueText,
  currentPace,
  emptyTrack,
  formatDuration,
  formatKm,
  formatPace,
  INTENSITY_INFO,
  nudgeText,
  paceFrom,
  paceNudge,
  planCues,
  resumeTrack,
  segmentAt,
  spokenDuration,
  spokenKm,
  spokenPace,
  splitPaces,
  timeline,
  totalSec,
  type Cue,
  type NudgeState,
  type Track,
} from '../../../engines/running';
import { persist } from '../../../firebase/repositories';
import { gpsLabel, useGps } from '../../../hooks/gps';
import { useNow, useWakeLock } from '../../../hooks/training';
import { beep } from '../../../lib/audio';
import { movingSecAt, pauseRun, resumeRun } from '../../../lib/runs';
import { speak, stopSpeaking, tick } from '../../../lib/voice';
import { clearRunNotification, isNative, showRunNotification } from '../../../native/platform';
import type { RunData, WorkoutLog } from '../../../types';
import { FinishRunSheet } from './FinishRunSheet';
import { SessionBar } from './SessionBar';

const DRAFT_EVERY_MS = 15_000;
const SYNC_EVERY_MS = 180_000;
const RUN_DRAFT_KEY = 'hybrid:runDraft';

function readRunDraft(id: string): WorkoutLog | null {
  try {
    const raw = localStorage.getItem(RUN_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WorkoutLog;
    return parsed?.id === id && parsed.status === 'active' ? parsed : null;
  } catch {
    return null;
  }
}

function writeRunDraft(log: WorkoutLog) {
  try {
    localStorage.setItem(RUN_DRAFT_KEY, JSON.stringify(log));
  } catch {
    /* storage blocked or quota exceeded */
  }
}

/** Rebuild GPS state from a saved run (after a reload). The anchor is dropped on purpose. */
function trackFrom(run: RunData | undefined): Track {
  const t = emptyTrack();
  if (!run) return t;
  const route = run.route ?? [];
  const n = route.length;
  return {
    ...t,
    distanceM: run.distanceM,
    splits: run.splits,
    route,
    lastRoute: n >= 2 ? { lat: route[n - 2]!, lng: route[n - 1]! } : undefined,
  };
}

export function LiveRun({ initial }: { initial: WorkoutLog }) {
  const store = useStore();
  const navigate = useNavigate();
  const { profile } = useProfile();
  const settings = runningSettings(profile);
  const targets = targetsFor(settings);
  const hydrated = useMemo(() => {
    const draft = readRunDraft(initial.id);
    return draft && draft.updatedAt > initial.updatedAt ? draft : initial;
  }, [initial]);
  const found = findRunSession(hydrated.run?.sessionId);
  const segments = useMemo(() => found?.session.segments ?? [], [found]);
  const tl = useMemo(() => timeline(segments), [segments]);
  const planTotal = totalSec(segments);
  const cues = useMemo(() => planCues(tl, settings.chattiness), [tl, settings.chattiness]);
  const gpsMode = hydrated.run?.mode === 'gps';

  const [log, setLog] = useState(hydrated);
  const logRef = useRef(hydrated);
  const trackRef = useRef<Track>(trackFrom(hydrated.run));
  const prevPosRef = useRef<number | null>(null);
  const lastTickRef = useRef(Date.now());
  const lastDraftRef = useRef(Date.now());
  const lastSyncRef = useRef(Date.now());
  const nudgeRef = useRef<NudgeState>({});
  const segIndexRef = useRef<number | null>(null);
  const splitsHeardRef = useRef(trackRef.current.splits.length);
  const planDoneRef = useRef(false);
  const notifiedSegRef = useRef<number | null>(-1);
  const lastNotifyRef = useRef(0);
  const [gapNotice, setGapNotice] = useState<string | null>(null);
  const [pocket, setPocket] = useState(false);
  const [finishOpen, setFinishOpen] = useState(false);

  useWakeLock(true);
  const now = useNow(true, 500);

  const runBackground = useMemo(
    () => ({ title: 'Hybrid · run in progress', message: 'Tracking your run with the screen off. Tap to return.', sinceMs: hydrated.startedAt }),
    [hydrated.startedAt],
  );

  const gps = useGps(
    gpsMode,
    (fix) => {
      const l = logRef.current;
      if (l.run?.pausedAt) return;
      // Use the fix's own time so fixes replayed after the screen was off land in the right km.
      trackRef.current = addFix(trackRef.current, fix, movingSecAt(l, Math.min(fix.t, Date.now())));
    },
    runBackground,
  );

  /** Copy live GPS numbers onto the log and save (fire-and-forget). */
  const snapshot = useCallback(
    (l: WorkoutLog, t: number): WorkoutLog => {
      const tr = trackRef.current;
      const run = { ...l.run!, distanceM: Math.round(tr.distanceM), splits: tr.splits, movingSec: Math.round(movingSecAt(l, t)) };
      if (tr.route.length) run.route = tr.route;
      return { ...l, run, updatedAt: t };
    },
    [],
  );
  const saveDraft = useCallback((next: WorkoutLog) => {
    logRef.current = next;
    setLog(next);
    lastDraftRef.current = Date.now();
    writeRunDraft(next);
  }, []);
  const commit = useCallback(
    (next: WorkoutLog) => {
      logRef.current = next;
      setLog(next);
      const t = Date.now();
      lastDraftRef.current = t;
      lastSyncRef.current = t;
      writeRunDraft(next);
      persist(store.workouts.save(next));
    },
    [store],
  );

  const voice = settings.voice;
  const say = (text: string) => (voice ? speak(text) : beep(1046, 160, 0.25));

  const handleCue = (c: Cue) => {
    if (c.kind === 'countdown') return tick(c.n ?? 1);
    if (c.kind === 'finish') {
      planDoneRef.current = true;
      const tr = trackRef.current;
      const mv = movingSecAt(logRef.current, Date.now());
      const dist = gpsMode && tr.distanceM > 50 ? ` ${spokenKm(tr.distanceM)} in ${spokenDuration(Math.round(mv / 30) * 30)}.` : '';
      return say(`Session complete.${dist} Great work. Tap finish when you're ready.`);
    }
    if (c.kind === 'start') {
      nudgeRef.current = {};
      if (!voice) return beep(1320, 260, 0.3);
    }
    if (!voice) return;
    const text = cueText(c, tl, gpsMode ? targets : null);
    if (text) speak(text);
  };

  // Main loop: cues, km splits, pace nudges and periodic saves.
  useEffect(() => {
    const t = Date.now();
    const gap = t - lastTickRef.current;
    lastTickRef.current = t;
    const l = logRef.current;
    if (l.run?.pausedAt) return;
    const mv = movingSecAt(l, t);
    const pos = mv + (l.run?.planShiftSec ?? 0);
    // First tick: fire the opening cue for a fresh run, but don't replay cues after a reload.
    const prev = prevPosRef.current ?? (pos < 3 ? -1 : pos - 0.5);
    prevPosRef.current = pos;

    if (gap > 5_000 && prev >= 0) {
      // The screen was off / app in background: JS was frozen. Re-orient instead of replaying.
      const seg = segmentAt(tl, pos);
      // The Android app keeps tracking natively and replays the gap; only the website loses it.
      if (gpsMode && !isNative) setGapNotice(`Tracking paused for ${formatDuration(gap / 1000)} while the screen was off, so distance may be short.`);
      if (seg && voice) speak(`Back with you. ${seg.label}, ${spokenDuration(Math.max(5, Math.round(seg.end - pos)))} left.`);
    } else {
      cuesBetween(cues, prev, pos).forEach(handleCue);
    }

    const tr = trackRef.current;
    if (tr.splits.length > splitsHeardRef.current) {
      splitsHeardRef.current = tr.splits.length;
      const last = splitPaces(tr.splits).at(-1);
      if (last) {
        const avg = paceFrom(last.km * 1000, tr.splits.at(-1)!.sec);
        const extra = settings.chattiness === 'chatty' && avg ? ` Average ${spokenPace(avg)}.` : '';
        say(`${spokenKm(last.km * 1000)}. That kilometre took ${spokenPace(last.sec)}.${extra}`);
      }
    }

    const seg = segmentAt(tl, pos);
    if (seg?.index !== segIndexRef.current) {
      segIndexRef.current = seg?.index ?? null;
      nudgeRef.current = {};
    }
    const target = seg && seg.intensity !== 'walk' ? targets?.[seg.intensity] : undefined;
    if (voice && gpsMode && seg && target && pos - seg.start >= 30 && seg.end - pos > 20) {
      const pace = currentPace(tr, t);
      const r = paceNudge(pace, target, nudgeRef.current, t, settings.chattiness);
      nudgeRef.current = r.state;
      if (r.nudge && pace) speak(nudgeText(r.nudge, pace, target));
    }

    // Persist locally every 15 s for crash safety, and sync to Firestore every 3 min.
    if (t - lastSyncRef.current >= SYNC_EVERY_MS) commit(snapshot(l, t));
    else if (t - lastDraftRef.current >= DRAFT_EVERY_MS) saveDraft(snapshot(l, t));

    // Android app: ongoing notification (lock screen / watch) with the live status.
    if (isNative && (seg?.index !== notifiedSegRef.current || t - lastNotifyRef.current >= 10_000)) {
      notifiedSegRef.current = seg?.index ?? null;
      lastNotifyRef.current = t;
      const title = seg ? `${seg.label} · ${INTENSITY_INFO[seg.intensity].label}` : planTotal > 0 && pos >= planTotal ? 'Plan complete' : log.name;
      const parts = [seg ? `${formatDuration(seg.end - pos)} left` : null, gpsMode ? formatKm(tr.distanceM) : null, `${formatDuration(mv)} total`];
      void showRunNotification(title, parts.filter(Boolean).join(' · ')).catch(() => undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now]);

  // Remove the run notification when leaving the run screen.
  useEffect(() => () => void clearRunNotification(), []);

  // Save when the app is hidden (phone locked / switched away).
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') commit(snapshot(logRef.current, Date.now()));
    };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, [commit, snapshot]);

  const paused = !!log.run?.pausedAt;
  const mv = movingSecAt(log, now);
  const pos = mv + (log.run?.planShiftSec ?? 0);
  const seg = segmentAt(tl, pos);
  const next = seg ? tl[seg.index + 1] : undefined;
  const target = seg && seg.intensity !== 'walk' ? targets?.[seg.intensity] : undefined;
  const tr = trackRef.current;
  const pace = gpsMode && !paused ? currentPace(tr, now) : null;
  const avg = gpsMode ? paceFrom(tr.distanceM, mv) : null;
  const planDone = planTotal > 0 && pos >= planTotal;
  const gpsInfo = gpsLabel(gps, now);
  const paceState = pace && target ? (pace < target.min - 5 ? 'fast' : pace > target.max + 5 ? 'slow' : 'on') : null;

  const togglePause = () => {
    const t = Date.now();
    const l = snapshot(logRef.current, t);
    if (paused) {
      trackRef.current = resumeTrack(trackRef.current);
      prevPosRef.current = null;
      lastTickRef.current = t;
      commit(resumeRun(l, t));
      if (voice) speak('Resuming.');
    } else {
      commit(pauseRun(l, t));
      if (voice) speak('Paused.');
    }
  };

  const skip = () => {
    if (!seg) return;
    const shift = (log.run?.planShiftSec ?? 0) + (seg.end - pos);
    const l = snapshot(logRef.current, Date.now());
    commit({ ...l, run: { ...l.run!, planShiftSec: shift } });
    // Let the next block's start cue fire on the coming tick.
    prevPosRef.current = mv + shift - 0.5;
  };

  const pausedBeforeFinish = useRef(false);

  const openFinish = () => {
    pausedBeforeFinish.current = paused;
    if (!paused) {
      const t = Date.now();
      commit(pauseRun(snapshot(logRef.current, t), t));
      stopSpeaking();
    }
    setFinishOpen(true);
  };

  const closeFinish = () => {
    setFinishOpen(false);
    if (!pausedBeforeFinish.current && logRef.current.run?.pausedAt) {
      const t = Date.now();
      trackRef.current = resumeTrack(trackRef.current);
      prevPosRef.current = null;
      lastTickRef.current = t;
      commit(resumeRun(snapshot(logRef.current, t), t));
    }
  };

  const minimise = useCallback(() => {
    // Leaving the screen stops GPS, so pause rather than silently losing distance.
    const t = Date.now();
    const cur = logRef.current;
    commit(cur.run?.pausedAt ? snapshot(cur, t) : pauseRun(snapshot(cur, t), t));
    navigate('/train?tab=run');
  }, [commit, navigate, snapshot]);

  // Android hardware back: exit pocket mode first, otherwise pause cleanly via minimise().
  useEffect(() => {
    const onBack = (e: Event) => {
      e.preventDefault();
      if (pocket) setPocket(false);
      else minimise();
    };
    window.addEventListener('hybrid:back', onBack);
    return () => window.removeEventListener('hybrid:back', onBack);
  }, [minimise, pocket]);

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col px-4 select-none" style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 16px)' }}>
      <header className="pt-safe flex items-center gap-2 pb-1">
        <IconButton label="Leave run screen (pauses the run)" onClick={minimise} className="mt-2 -ml-2">
          <ChevronDown className="size-6" />
        </IconButton>
        <p className="min-w-0 flex-1 truncate pt-2 font-semibold">{log.name}</p>
        {gpsMode && (
          <span className={cx('mt-2 rounded-full px-2.5 py-1 text-xs font-medium', gpsInfo.good ? 'bg-accent/15 text-accent' : 'bg-surface-2 text-muted')}>{gpsInfo.text}</span>
        )}
      </header>

      {gapNotice && (
        <button type="button" onClick={() => setGapNotice(null)} className="mb-2 rounded-xl bg-fat/15 px-3 py-2 text-left text-xs text-text">
          {gapNotice} <span className="text-muted">(tap to dismiss)</span>
        </button>
      )}

      {/* Current block */}
      <section className="flex flex-1 flex-col items-center justify-center gap-2 text-center" aria-live="polite">
        {paused ? (
          <p className="text-sm font-bold tracking-widest text-fat uppercase">Paused</p>
        ) : seg ? (
          <span
            className="rounded-full px-3 py-1 text-xs font-bold tracking-wide text-black uppercase"
            style={{ background: INTENSITY_INFO[seg.intensity].colour, opacity: seg.intensity === 'walk' ? 0.7 : 1 }}
          >
            {INTENSITY_INFO[seg.intensity].label}
          </span>
        ) : null}
        <h2 className="text-2xl font-extrabold">{seg ? seg.label : planDone ? 'Plan complete 🎉' : 'Running'}</h2>
        <p className="text-7xl font-black tabular-nums">{seg ? formatDuration(seg.end - pos) : formatDuration(mv)}</p>
        {seg && (
          <p className="max-w-xs text-sm text-muted">
            {target ? (
              <>
                Target <span className="font-semibold text-text tabular-nums">{formatPace(target.min)}–{formatPace(target.max)}</span> /km
              </>
            ) : (
              INTENSITY_INFO[seg.intensity].effort
            )}
          </p>
        )}
        {planDone && <p className="text-sm text-muted">Keep moving to cool down, or tap Finish to save.</p>}
        {next && (
          <p className="text-sm text-muted">
            Next: <span className="font-medium text-text">{next.intensity === 'walk' ? 'Walk' : INTENSITY_INFO[next.intensity].label}</span> {formatDuration(next.sec)}
          </p>
        )}
      </section>

      {planTotal > 0 && (
        <div className="mb-4">
          <SessionBar segments={segments} position={Math.min(pos, planTotal)} />
          <p className="mt-1.5 flex justify-between text-xs text-muted tabular-nums">
            <span>{formatDuration(Math.min(pos, planTotal))}</span>
            <span>{formatDuration(Math.max(0, planTotal - pos))} left</span>
          </p>
        </div>
      )}

      {/* Stats */}
      <dl className="mb-4 grid grid-cols-2 gap-2">
        <Stat label="Time" value={formatDuration(mv)} />
        {gpsMode ? <Stat label="Distance" value={formatKm(tr.distanceM)} /> : <Stat label="Plan left" value={planTotal ? formatDuration(Math.max(0, planTotal - pos)) : '—'} />}
        {gpsMode && (
          <>
            <Stat
              label="Pace now"
              value={formatPace(pace)}
              unit="/km"
              tone={paceState === 'on' ? 'good' : paceState ? 'warn' : undefined}
              note={paceState === 'fast' ? 'Ease off' : paceState === 'slow' ? 'Pick it up' : paceState === 'on' ? 'On target' : undefined}
            />
            <Stat label="Average" value={formatPace(avg)} unit="/km" />
          </>
        )}
      </dl>

      {/* Controls */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
        <Button variant="secondary" onClick={() => setPocket(true)} aria-label="Pocket mode (dark screen)">
          <Moon className="size-5" aria-hidden="true" /> Pocket
        </Button>
        <button
          type="button"
          onClick={togglePause}
          aria-label={paused ? 'Resume' : 'Pause'}
          className={cx('flex size-20 items-center justify-center rounded-full transition active:scale-95', paused ? 'bg-accent text-accent-ink' : 'bg-surface-2 text-text')}
        >
          {paused ? <Play className="size-8" aria-hidden="true" /> : <Pause className="size-8" aria-hidden="true" />}
        </button>
        <Button variant="secondary" onClick={skip} disabled={!seg || paused}>
          <SkipForward className="size-5" aria-hidden="true" /> Skip
        </Button>
      </div>
      <Button variant="danger" block className="mt-3" onClick={openFinish}>
        <Square className="size-4" aria-hidden="true" /> Finish
      </Button>

      {pocket && (
        <PocketScreen
          onExit={() => setPocket(false)}
          big={seg ? formatDuration(seg.end - pos) : formatDuration(mv)}
          label={paused ? 'Paused' : seg ? seg.label : planDone ? 'Plan complete' : 'Running'}
          sub={gpsMode ? `${formatKm(tr.distanceM)} · ${formatPace(pace)} /km` : formatDuration(mv)}
        />
      )}

      {finishOpen && (
        <FinishRunSheet
          log={snapshot(logRef.current, Date.now())}
          programmeSession={found}
          onClose={closeFinish}
        />
      )}
    </div>
  );
}

function Stat({ label, value, unit, tone, note }: { label: string; value: string; unit?: string; tone?: 'good' | 'warn'; note?: string }) {
  return (
    <div className={cx('rounded-2xl border bg-surface px-3 py-2.5', tone === 'good' ? 'border-accent/60' : tone === 'warn' ? 'border-fat/70' : 'border-border/60')}>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="text-2xl font-extrabold tabular-nums">
        {value}
        {unit && <span className="ml-0.5 text-xs font-medium text-muted">{unit}</span>}
      </dd>
      {note && <p className={cx('text-xs font-semibold', tone === 'good' ? 'text-accent' : 'text-fat')}>{note}</p>}
    </div>
  );
}

/** Near-black screen (OLED-friendly) that ignores single taps; tap twice to return. */
function PocketScreen({ onExit, big, label, sub }: { onExit: () => void; big: string; label: string; sub: string }) {
  const lastTap = useRef(0);
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label="Pocket mode. Tap twice to return."
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-black text-zinc-500"
      onClick={() => {
        const t = Date.now();
        if (t - lastTap.current < 600) onExit();
        lastTap.current = t;
      }}
      onKeyDown={(e) => e.key === 'Escape' && onExit()}
    >
      <p className="text-lg font-semibold">{label}</p>
      <p className="text-6xl font-black tabular-nums">{big}</p>
      <p className="text-base tabular-nums">{sub}</p>
      <p className="absolute bottom-10 text-xs text-zinc-700">Tap twice to return</p>
    </div>
  );
}
