import type { ButtonHTMLAttributes, HTMLAttributes, InputHTMLAttributes, ReactNode } from 'react';
import { useId } from 'react';

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-accent-ink btn-primary-glow',
  secondary: 'bg-surface-2/85 text-text hover:bg-surface-2',
  ghost: 'text-text hover:bg-surface-2/80',
  danger: 'bg-danger/15 text-danger',
};

export function Button({
  variant = 'primary',
  block,
  className,
  type = 'button',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; block?: boolean }) {
  return (
    <button
      type={type}
      className={cx(
        'inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl px-4 text-[15px] font-semibold transition select-none active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40',
        VARIANTS[variant],
        block && 'w-full',
        className,
      )}
      {...props}
    />
  );
}

export function IconButton({
  label,
  className,
  type = 'button',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cx(
        'inline-flex size-11 shrink-0 items-center justify-center rounded-full text-text transition hover:bg-surface-2/80 active:scale-95 disabled:opacity-40',
        className,
      )}
      {...props}
    />
  );
}

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cx('card-surface rounded-3xl bg-surface p-4', className)} {...props} />;
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex min-h-7 items-center justify-between gap-2">
      <h2 className="text-[13px] font-semibold tracking-tight text-muted">{children}</h2>
      {action}
    </div>
  );
}

export function Chip({
  selected,
  className,
  type = 'button',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { selected?: boolean }) {
  return (
    <button
      type={type}
      aria-pressed={selected}
      className={cx(
        'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full px-4 text-sm font-medium transition active:scale-95',
        selected ? 'bg-accent text-accent-ink shadow-xs' : 'bg-surface-2/85 text-text hover:bg-surface-2',
        className,
      )}
      {...props}
    />
  );
}

interface FieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> {
  label: string;
  value: string;
  onChange: (value: string) => void;
  unit?: string;
  hint?: string;
}

export function TextField({ label, value, onChange, unit, hint, className, id, ...props }: FieldProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  return (
    <label htmlFor={inputId} className={cx('block', className)}>
      <span className="mb-1 block text-[13px] font-medium text-muted">{label}</span>
      <span className="flex min-h-12 items-center rounded-2xl border border-border/80 bg-surface-2/50 px-3.5 transition focus-within:border-accent focus-within:bg-surface">
        <input
          id={inputId}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="min-w-0 flex-1 bg-transparent py-2 text-text outline-none placeholder:text-muted/70"
          {...props}
        />
        {unit && <span className="pl-2 text-sm text-muted">{unit}</span>}
      </span>
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

export function NumberField(props: FieldProps & { decimal?: boolean }) {
  const { decimal = true, ...rest } = props;
  return <TextField type="text" inputMode={decimal ? 'decimal' : 'numeric'} autoComplete="off" {...rest} />;
}

/** Parse a user-typed number ("72,5" works too). Returns undefined for blanks, invalid or negative values by default. */
export function parseNum(v: string, opts?: { allowNegative?: boolean }): number | undefined {
  const t = v.trim().replace(',', '.');
  if (t === '') return undefined;
  const n = Number(t);
  if (!Number.isFinite(n)) return undefined;
  if (!opts?.allowNegative && n < 0) return undefined;
  return n;
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  className,
}: {
  options: { value: T; label: ReactNode }[];
  value: T;
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <div role="tablist" className={cx('flex gap-1 rounded-2xl bg-surface-2/85 p-1', className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={o.value === value}
          onClick={() => onChange(o.value)}
          className={cx(
            'flex min-h-10 flex-1 items-center justify-center gap-1 rounded-xl px-2 text-sm font-medium transition',
            o.value === value ? 'bg-surface text-text shadow-xs' : 'text-muted hover:text-text',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function EmptyState({ icon, title, children }: { icon?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-8 text-center">
      {icon && <div className="text-muted">{icon}</div>}
      <p className="font-semibold">{title}</p>
      {children && <div className="text-sm text-muted">{children}</div>}
    </div>
  );
}

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center p-8">
      <span className="size-8 animate-spin rounded-full border-4 border-surface-2 border-t-accent" />
      <span className="sr-only">{label}</span>
    </div>
  );
}
