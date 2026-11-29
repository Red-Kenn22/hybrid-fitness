import { cx } from '../../../components/ui';
import { formatDuration, INTENSITY_INFO, timeline, totalSec, type PaceRange } from '../../../engines/running';
import { formatPace } from '../../../engines/running';
import type { RunIntensity, RunSegment } from '../../../types';

/** Proportional strip of a session's blocks, coloured by effort, with an optional position marker. */
export function SessionBar({ segments, position, className }: { segments: RunSegment[]; position?: number; className?: string }) {
  const total = totalSec(segments) || 1;
  return (
    <div className={cx('relative', className)}>
      <div className="flex h-3 w-full gap-px overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
        {segments.map((s, i) => (
          <span
            key={i}
            className="h-full"
            style={{ width: `${(s.sec / total) * 100}%`, background: INTENSITY_INFO[s.intensity].colour, opacity: s.intensity === 'walk' ? 0.35 : 0.9 }}
          />
        ))}
      </div>
      {position !== undefined && (
        <span
          className="absolute -top-1 h-5 w-1 -translate-x-1/2 rounded-full bg-text shadow"
          style={{ left: `${Math.min(100, (position / total) * 100)}%` }}
          aria-hidden="true"
        />
      )}
    </div>
  );
}

/** Blocks collapsed into readable rows, e.g. "Run 1–6 of 6 · Easy · 1:00 each". */
export function SegmentList({ segments, targets }: { segments: RunSegment[]; targets: Partial<Record<RunIntensity, PaceRange>> | null }) {
  const tl = timeline(segments);
  return (
    <ol className="flex flex-col gap-1 text-sm">
      {tl.map((s) => {
        const target = targets?.[s.intensity];
        return (
          <li key={s.index} className="flex items-center gap-2">
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: INTENSITY_INFO[s.intensity].colour, opacity: s.intensity === 'walk' ? 0.4 : 1 }} aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate">
              {s.label} <span className="text-muted">· {INTENSITY_INFO[s.intensity].label}</span>
            </span>
            {target && <span className="text-xs text-muted tabular-nums">{formatPace(target.min)}–{formatPace(target.max)}</span>}
            <span className="w-12 text-right font-medium tabular-nums">{formatDuration(s.sec)}</span>
          </li>
        );
      })}
    </ol>
  );
}
