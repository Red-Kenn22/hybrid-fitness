import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useProfile, useStore } from '../../../app/StoreProvider';
import { BottomSheet } from '../../../components/BottomSheet';
import { Button, cx, NumberField, parseNum, TextField } from '../../../components/ui';
import { runningSettings } from '../../../data/running';
import { formatDuration, formatKm, formatPace, paceFrom, splitPaces } from '../../../engines/running';
import { persist } from '../../../firebase/repositories';
import { finishRun, movingSecAt } from '../../../lib/runs';
import { stopSpeaking } from '../../../lib/voice';
import type { RunProgramme, RunSession, WorkoutLog } from '../../../types';

const RPE_LABELS: Record<number, string> = {
  1: 'Very easy',
  2: 'Very easy',
  3: 'Easy',
  4: 'Easy',
  5: 'Moderate',
  6: 'Moderate',
  7: 'Hard',
  8: 'Hard',
  9: 'Very hard',
  10: 'All out',
};

/** Wrap up a live run: effort, distance (treadmill), note; save or discard. */
export function FinishRunSheet({
  log,
  programmeSession,
  onClose,
}: {
  log: WorkoutLog;
  programmeSession: { programme: RunProgramme; session: RunSession; index: number } | null;
  onClose: () => void;
}) {
  const store = useStore();
  const navigate = useNavigate();
  const { profile, saveProfile } = useProfile();
  const run = log.run!;
  const treadmill = run.mode === 'treadmill';
  const [rpe, setRpe] = useState<number | undefined>(undefined);
  const [note, setNote] = useState('');
  const [kmText, setKmText] = useState(treadmill ? '' : (run.distanceM / 1000).toFixed(2));
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const mv = movingSecAt(log, Date.now());
  const km = parseNum(kmText);
  const distanceM = km !== undefined && km >= 0 && km < 300 ? km * 1000 : run.distanceM;
  const avg = paceFrom(distanceM, mv);
  const splits = splitPaces(run.splits);

  const save = () => {
    stopSpeaking();
    try {
      localStorage.removeItem('hybrid:runDraft');
    } catch {
      /* storage blocked */
    }
    const done = finishRun(log, Date.now(), { rpe, note: note.trim() || undefined, distanceM });
    persist(store.workouts.save(done));
    // Advance the plan if this was its next (or a later) session.
    const settings = runningSettings(profile);
    if (programmeSession && settings.plan?.programmeId === programmeSession.programme.id) {
      saveProfile({
        ...profile,
        running: { ...settings, plan: { ...settings.plan, nextIndex: Math.max(settings.plan.nextIndex, programmeSession.index + 1) } },
      });
    }
    navigate(`/train?tab=run&done=${done.id}`, { replace: true });
  };

  const discard = () => {
    stopSpeaking();
    try {
      localStorage.removeItem('hybrid:runDraft');
    } catch {
      /* storage blocked */
    }
    persist(store.workouts.remove(log.id));
    navigate('/train?tab=run', { replace: true });
  };

  return (
    <BottomSheet
      open
      onClose={onClose}
      title="Finish run"
      footer={
        <div className="flex flex-col gap-2">
          <Button block onClick={save}>
            Save run
          </Button>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={onClose}>
              Keep going
            </Button>
            {confirmDiscard ? (
              <Button variant="danger" onClick={discard}>
                Discard run
              </Button>
            ) : (
              <Button variant="ghost" onClick={() => setConfirmDiscard(true)}>
                <Trash2 className="size-4" aria-hidden="true" /> Discard
              </Button>
            )}
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <dl className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-surface-2/60 py-2">
            <dt className="text-xs text-muted">Time</dt>
            <dd className="text-lg font-bold tabular-nums">{formatDuration(mv)}</dd>
          </div>
          <div className="rounded-xl bg-surface-2/60 py-2">
            <dt className="text-xs text-muted">Distance</dt>
            <dd className="text-lg font-bold tabular-nums">{distanceM > 0 ? formatKm(distanceM) : '—'}</dd>
          </div>
          <div className="rounded-xl bg-surface-2/60 py-2">
            <dt className="text-xs text-muted">Avg pace</dt>
            <dd className="text-lg font-bold tabular-nums">{formatPace(avg)}</dd>
          </div>
        </dl>

        <NumberField
          label={treadmill ? 'Distance from the treadmill' : 'Distance (correct it if GPS was off)'}
          unit="km"
          value={kmText}
          onChange={setKmText}
          placeholder="e.g. 5.2"
        />

        <fieldset>
          <legend className="mb-2 text-sm font-medium text-muted">How hard was it? (RPE)</legend>
          <div className="grid grid-cols-5 gap-1.5">
            {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={rpe === n}
                onClick={() => setRpe(rpe === n ? undefined : n)}
                className={cx('min-h-11 rounded-xl text-sm font-semibold transition', rpe === n ? 'bg-accent text-accent-ink' : 'bg-surface-2')}
              >
                {n}
              </button>
            ))}
          </div>
          <p className="mt-1 h-4 text-xs text-muted">{rpe ? (RPE_LABELS[rpe] ?? RPE_LABELS[rpe + 1] ?? '') : ''}</p>
        </fieldset>

        <TextField label="Note" value={note} onChange={setNote} placeholder="How did it feel?" />

        {splits.length > 0 && (
          <section>
            <h3 className="mb-1 text-sm font-medium text-muted">Splits</h3>
            <ul className="grid grid-cols-3 gap-1 text-sm tabular-nums">
              {splits.map((s) => (
                <li key={s.km} className="rounded-lg bg-surface-2/60 px-2 py-1">
                  <span className="text-muted">km {s.km}</span> <span className="font-semibold">{formatPace(s.sec)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </BottomSheet>
  );
}
