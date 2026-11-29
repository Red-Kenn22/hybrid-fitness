import { useState } from 'react';
import { useProfile, useStore } from '../../../app/StoreProvider';
import { BottomSheet } from '../../../components/BottomSheet';
import { Button, cx, NumberField, parseNum, TextField } from '../../../components/ui';
import { todayKey } from '../../../engines/dates';
import { formatPace, paceFrom, parseDuration } from '../../../engines/running';
import { persist } from '../../../firebase/repositories';
import { useCycles } from '../../../hooks/data';
import { manualRunLog } from '../../../lib/runs';
import { cycleSnapshot } from '../trainingActions';

/** Log a run done without the app (watch, parkrun, treadmill at the gym…). */
export function LogRunSheet({ onClose }: { onClose: () => void }) {
  const store = useStore();
  const { profile } = useProfile();
  const cycles = useCycles();
  const today = todayKey();
  const [date, setDate] = useState(today);
  const [km, setKm] = useState('');
  const [time, setTime] = useState('');
  const [rpe, setRpe] = useState<number | undefined>(undefined);
  const [note, setNote] = useState('');
  const distanceM = (parseNum(km) ?? 0) * 1000;
  const sec = parseDuration(time);
  const valid = distanceM > 0 && distanceM < 300_000 && sec !== null;

  return (
    <BottomSheet
      open
      onClose={onClose}
      title="Log a run"
      footer={
        <Button
          block
          disabled={!valid}
          onClick={() => {
            if (!valid) return;
            persist(store.workouts.save(manualRunLog({ date, distanceM, movingSec: sec, rpe, note: note.trim() || undefined, cycle: date === today ? cycleSnapshot(profile, cycles) : null })));
            onClose();
          }}
        >
          Save run
        </Button>
      }
    >
      <div className="flex flex-col gap-3">
        <TextField label="Date" type="date" max={today} value={date} onChange={(d) => d && setDate(d)} />
        <div className="grid grid-cols-2 gap-3">
          <NumberField label="Distance" unit="km" value={km} onChange={setKm} placeholder="5.0" />
          <TextField label="Time" value={time} onChange={setTime} placeholder="27:30" inputMode="numeric" hint={time && sec === null ? 'mm:ss or h:mm:ss' : undefined} />
        </div>
        {valid && <p className="text-sm text-muted">Average pace {formatPace(paceFrom(distanceM, sec))} /km</p>}
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-muted">Effort (RPE, optional)</legend>
          <div className="grid grid-cols-5 gap-1.5">
            {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={rpe === n}
                onClick={() => setRpe(rpe === n ? undefined : n)}
                className={cx('min-h-11 rounded-xl text-sm font-semibold', rpe === n ? 'bg-accent text-accent-ink' : 'bg-surface-2')}
              >
                {n}
              </button>
            ))}
          </div>
        </fieldset>
        <TextField label="Note" value={note} onChange={setNote} placeholder="parkrun, hilly, felt strong…" />
      </div>
    </BottomSheet>
  );
}
