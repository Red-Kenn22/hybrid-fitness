import { cx } from './ui';

/** Circular progress ring. Turns to a warning outline when well over target. */
export function MacroRing({
  value,
  target,
  label,
  unit = 'g',
  color,
  size = 76,
  stroke = 6.5,
  large,
  compact,
}: {
  value: number;
  target: number;
  label: string;
  unit?: string;
  /** CSS colour, e.g. var(--protein) */
  color: string;
  size?: number;
  stroke?: number;
  large?: boolean;
  /** Render only the ring (omits the label and remaining text underneath). */
  compact?: boolean;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = target > 0 ? value / target : 0;
  const shown = Math.min(pct, 1);
  const over = pct > 1.05;
  const remaining = Math.round(target - value);

  return (
    <div className="flex flex-col items-center gap-1" aria-label={`${label}: ${Math.round(value)} of ${target} ${unit}`} role="img">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-2)" strokeOpacity={0.78} strokeWidth={stroke} />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - shown)}
            style={{ transition: 'stroke-dashoffset 550ms cubic-bezier(0.22, 1, 0.36, 1)' }}
          />
          {over && (
            <circle
              cx={size / 2}
              cy={size / 2}
              r={r - stroke}
              fill="none"
              stroke="var(--danger)"
              strokeWidth={2}
              strokeDasharray="3 4"
            />
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
          <span className={cx('font-bold tracking-[-0.02em] tabular-nums', large ? 'text-xl' : 'text-[15px]')}>
            {Math.round(value).toLocaleString('en-GB')}
          </span>
          <span className={cx('mt-0.5 font-medium text-muted tabular-nums', large ? 'text-[11px]' : 'text-[10px]')}>
            {compact ? unit : `/${target}${unit === 'kcal' ? '' : unit}`}
          </span>
        </div>
      </div>
      {!compact && (
        <>
          <span className="mt-0.5 text-xs font-semibold">{label}</span>
          <span className={cx('text-[11px] tabular-nums', remaining < 0 ? 'text-danger' : 'text-muted')}>
            {remaining >= 0 ? `${remaining}${unit === 'kcal' ? '' : unit} left` : `${-remaining}${unit === 'kcal' ? '' : unit} over`}
          </span>
        </>
      )}
    </div>
  );
}
