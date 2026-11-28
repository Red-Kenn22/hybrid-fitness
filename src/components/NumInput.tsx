import { useEffect, useState } from 'react';
import { NumberField, parseNum } from './ui';

/**
 * Numeric input that keeps the user's raw text (so "72." or "" are allowed mid-typing)
 * while reporting parsed numbers upwards.
 */
export function NumInput({
  label,
  value,
  onValue,
  unit,
  decimal = true,
  hint,
  placeholder,
  className,
  onCommit,
}: {
  label: string;
  value: number | undefined;
  onValue?: (v: number | undefined) => void;
  /** Called on blur / Enter with the parsed value. */
  onCommit?: (v: number | undefined) => void;
  unit?: string;
  decimal?: boolean;
  hint?: string;
  placeholder?: string;
  className?: string;
}) {
  const [text, setText] = useState(value === undefined ? '' : String(value));

  useEffect(() => {
    setText((t) => (parseNum(t) === value ? t : value === undefined ? '' : String(value)));
  }, [value]);

  return (
    <NumberField
      label={label}
      value={text}
      unit={unit}
      decimal={decimal}
      hint={hint}
      placeholder={placeholder}
      className={className}
      onChange={(t) => {
        setText(t);
        onValue?.(parseNum(t));
      }}
      onBlur={() => onCommit?.(parseNum(text))}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
      }}
    />
  );
}
