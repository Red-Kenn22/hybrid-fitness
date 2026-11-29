import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useStore } from '../../app/StoreProvider';
import { BottomSheet } from '../../components/BottomSheet';
import { Button, TextField } from '../../components/ui';
import { diffDays, formatUK } from '../../engines/dates';
import type { CycleRecord } from '../../types';
import { deleteCycle, editPeriod } from './cycleActions';

/** Change a logged period's start/end dates, or delete it. */
export function EditPeriodSheet({ cycle, cycles, today, onClose }: { cycle: CycleRecord; cycles: CycleRecord[]; today: string; onClose: () => void }) {
  const store = useStore();
  const [start, setStart] = useState(cycle.startDate);
  const [end, setEnd] = useState(cycle.endDate ?? '');
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const isLatest = !cycles.some((c) => c.id !== cycle.id && c.startDate > cycle.startDate);
  const days = end && start && end >= start ? diffDays(start, end) + 1 : null;

  const save = () => {
    const err = editPeriod(store, cycles, cycle.id, start, end || undefined, today);
    if (err) setError(err);
    else onClose();
  };

  return (
    <BottomSheet
      open
      onClose={onClose}
      title={`Period from ${formatUK(cycle.startDate)}`}
      footer={
        <div className="flex gap-2">
          {confirmDelete ? (
            <Button
              variant="danger"
              onClick={() => {
                deleteCycle(store, cycles, cycle.id);
                onClose();
              }}
            >
              Delete period
            </Button>
          ) : (
            <Button variant="secondary" onClick={() => setConfirmDelete(true)} aria-label="Delete this period">
              <Trash2 className="size-4" aria-hidden="true" />
            </Button>
          )}
          <Button block onClick={save} disabled={!start}>
            Save changes
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        <TextField label="First day" type="date" max={today} value={start} onChange={(v) => { setStart(v); setError(null); }} />
        <TextField
          label="Last day"
          type="date"
          min={start}
          max={today}
          value={end}
          onChange={(v) => {
            setEnd(v);
            setError(null);
          }}
          hint={days ? `${days}-day period` : isLatest ? 'Leave blank if it’s still going.' : undefined}
        />
        {end && isLatest && (
          <button type="button" className="min-h-11 self-start text-sm font-medium text-accent" onClick={() => setEnd('')}>
            Clear end date (still ongoing)
          </button>
        )}
        {error && (
          <p role="alert" className="rounded-xl bg-danger/15 p-3 text-sm text-danger">
            {error}
          </p>
        )}
        <p className="text-xs text-muted">Cycle lengths and predictions update automatically after you save.</p>
      </div>
    </BottomSheet>
  );
}
