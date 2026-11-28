import { NumInput } from '../../components/NumInput';
import { Card, SectionTitle, TextField } from '../../components/ui';
import { formatUK } from '../../engines/dates';
import { useDailyLog } from '../../hooks/data';
import type { DailyLog } from '../../types';
import { useState } from 'react';

const ratio = (w?: number, h?: number) => (w && h ? (w / h).toFixed(2) : '—');

/** Waist / hip logger (stored on that day's dailyLog.metrics) + recent history. */
export function MeasurementsCard({ logs, today }: { logs: DailyLog[]; today: string }) {
  const [date, setDate] = useState(today);
  const { log, update } = useDailyLog(date);

  const set = (key: 'waistCm' | 'hipCm', v: number | undefined) =>
    update((l) => {
      const metrics = { ...l.metrics };
      if (v === undefined || v <= 0) delete metrics[key];
      else metrics[key] = Math.round(v * 10) / 10;
      return { ...l, metrics };
    });

  const history = logs.filter((l) => l.metrics.waistCm || l.metrics.hipCm).reverse();
  const oldest = history[history.length - 1];
  const newest = history[0];

  return (
    <Card>
      <SectionTitle>Measurements</SectionTitle>
      <div className="flex flex-col gap-3">
        <TextField label="Date" type="date" max={today} value={date} onChange={(d) => d && setDate(d)} />
        <div className="grid grid-cols-2 gap-3">
          <NumInput key={`w${date}`} label="Waist" unit="cm" placeholder="—" value={log.metrics.waistCm} onCommit={(v) => set('waistCm', v)} />
          <NumInput key={`h${date}`} label="Hips" unit="cm" placeholder="—" value={log.metrics.hipCm} onCommit={(v) => set('hipCm', v)} />
        </div>
        <p className="text-xs text-muted">Measure at the navel and the widest point of the hips, first thing in the morning.</p>
      </div>

      {history.length > 0 && (
        <>
          {oldest && newest && oldest !== newest && (
            <p className="mt-4 text-sm">
              Since {formatUK(oldest.date)}:{' '}
              {newest.metrics.waistCm && oldest.metrics.waistCm && (
                <span className="font-semibold">waist {(newest.metrics.waistCm - oldest.metrics.waistCm).toFixed(1)} cm</span>
              )}
              {newest.metrics.hipCm && oldest.metrics.hipCm && (
                <span className="font-semibold">, hips {(newest.metrics.hipCm - oldest.metrics.hipCm).toFixed(1)} cm</span>
              )}
            </p>
          )}
          <table className="mt-3 w-full text-sm tabular-nums">
            <thead className="text-left text-xs text-muted">
              <tr>
                <th className="py-2 font-medium">Date</th>
                <th className="py-2 text-right font-medium">Waist</th>
                <th className="py-2 text-right font-medium">Hips</th>
                <th className="py-2 text-right font-medium">W:H</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {history.slice(0, 12).map((l) => (
                <tr key={l.date}>
                  <td className="py-2">{formatUK(l.date)}</td>
                  <td className="py-2 text-right">{l.metrics.waistCm ? `${l.metrics.waistCm} cm` : '—'}</td>
                  <td className="py-2 text-right">{l.metrics.hipCm ? `${l.metrics.hipCm} cm` : '—'}</td>
                  <td className="py-2 text-right">{ratio(l.metrics.waistCm, l.metrics.hipCm)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </Card>
  );
}
