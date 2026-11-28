import { useState } from 'react';
import { useStore } from '../../app/StoreProvider';
import { BottomSheet } from '../../components/BottomSheet';
import { Button, Chip } from '../../components/ui';
import { SYMPTOM_OPTIONS } from '../../engines/cycle';
import { formatFriendly } from '../../engines/dates';
import { useDailyLog } from '../../hooks/data';
import type { CycleCheckIn, CycleRecord, FlowIntensity } from '../../types';
import { endPeriod, openPeriod, periodCovering, startPeriod } from './cycleActions';

const FLOWS: { value: FlowIntensity; label: string }[] = [
  { value: 'spotting', label: 'Spotting' },
  { value: 'light', label: 'Light' },
  { value: 'medium', label: 'Medium' },
  { value: 'heavy', label: 'Heavy' },
];

const ENERGY = ['😩', '😕', '😐', '🙂', '⚡'];

export function DayCheckInSheet({
  date,
  cycles,
  today,
  onClose,
}: {
  date: string | null;
  cycles: CycleRecord[];
  today: string;
  onClose: () => void;
}) {
  return (
    <BottomSheet open={date !== null} onClose={onClose} title={date ? formatFriendly(date) : ''}>
      {date && <CheckInBody key={date} date={date} cycles={cycles} today={today} onClose={onClose} />}
    </BottomSheet>
  );
}

function CheckInBody({ date, cycles, today, onClose }: { date: string; cycles: CycleRecord[]; today: string; onClose: () => void }) {
  const store = useStore();
  const { log, update } = useDailyLog(date);
  const [error, setError] = useState<string | null>(null);
  const checkIn: CycleCheckIn = log.cycle ?? { symptoms: [] };

  const setCheckIn = (patch: Partial<CycleCheckIn>) =>
    update((l) => {
      const next: CycleCheckIn = { ...(l.cycle ?? { symptoms: [] }), ...patch };
      if (next.flow === undefined) delete next.flow;
      if (next.energy === undefined) delete next.energy;
      return { ...l, cycle: next };
    });

  const toggleSymptom = (s: string) =>
    setCheckIn({ symptoms: checkIn.symptoms.includes(s) ? checkIn.symptoms.filter((x) => x !== s) : [...checkIn.symptoms, s] });

  const isFuture = date > today;
  const open = openPeriod(cycles);
  const covering = periodCovering(cycles, date);
  const canEnd = open && date >= open.startDate && !isFuture;
  const startsHere = cycles.some((c) => c.startDate === date);

  return (
    <div className="flex flex-col gap-5">
      {!isFuture && (
        <div className="flex flex-col gap-2">
          {!startsHere && !covering && (
            <Button
              block
              className="bg-menstrual text-white"
              onClick={() => {
                const err = startPeriod(store, cycles, date);
                if (err) setError(err);
                else {
                  if (!checkIn.flow) setCheckIn({ flow: 'medium' });
                  onClose();
                }
              }}
            >
              Period started this day
            </Button>
          )}
          {canEnd && open && (
            <Button
              variant="secondary"
              block
              onClick={() => {
                const err = endPeriod(store, open, date);
                if (err) setError(err);
                else onClose();
              }}
            >
              Period ended this day
            </Button>
          )}
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
        </div>
      )}

      {isFuture ? (
        <p className="text-sm text-muted">Check-ins can be added on the day.</p>
      ) : (
        <>
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">Flow</legend>
            <div className="flex flex-wrap gap-2">
              <Chip selected={!checkIn.flow} onClick={() => setCheckIn({ flow: undefined })}>
                None
              </Chip>
              {FLOWS.map((f) => (
                <Chip key={f.value} selected={checkIn.flow === f.value} onClick={() => setCheckIn({ flow: f.value })}>
                  {f.label}
                </Chip>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="mb-2 text-sm font-semibold">Symptoms</legend>
            <div className="flex flex-wrap gap-2">
              {SYMPTOM_OPTIONS.map((s) => (
                <Chip key={s} selected={checkIn.symptoms.includes(s)} onClick={() => toggleSymptom(s)}>
                  {s}
                </Chip>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="mb-2 text-sm font-semibold">Energy</legend>
            <div className="flex gap-2">
              {ENERGY.map((emoji, i) => (
                <Chip
                  key={i}
                  selected={checkIn.energy === i + 1}
                  aria-label={`Energy ${i + 1} of 5`}
                  className="flex-1 px-0 text-xl"
                  onClick={() => setCheckIn({ energy: checkIn.energy === i + 1 ? undefined : i + 1 })}
                >
                  {emoji}
                </Chip>
              ))}
            </div>
          </fieldset>
          <p className="text-xs text-muted">Saved automatically.</p>
        </>
      )}
    </div>
  );
}
