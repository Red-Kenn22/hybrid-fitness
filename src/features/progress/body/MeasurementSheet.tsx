import { Trash2 } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { BottomSheet } from '../../../components/BottomSheet';
import { Button, NumberField, parseNum, TextField } from '../../../components/ui';
import { formatUK } from '../../../engines/dates';
import { BODY_SITES, bodyOf, SITE_LABEL, SITE_TIPS, withBody } from '../../../engines/measurements';
import { useDailyLog } from '../../../hooks/data';
import type { BodyMeasurements, BodySite } from '../../../types';

const MIN_CM = 5;
const MAX_CM = 300;

type Texts = Partial<Record<BodySite, string>>;
const toTexts = (b: BodyMeasurements): Texts => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, String(v)]));

/**
 * Add or edit one day's measurements. Every enabled site is on one form; Enter / Next on the
 * keypad jumps to the following field. Sites hidden in settings still show if that day has a
 * value, so nothing is lost silently.
 */
export function MeasurementSheet({
  open,
  onClose,
  initialDate,
  editing,
  sites,
  today,
}: {
  open: boolean;
  onClose: () => void;
  initialDate: string;
  /** True when opened from a history entry (enables moving the date and Delete). */
  editing: boolean;
  sites: BodySite[];
  today: string;
}) {
  const [date, setDate] = useState(initialDate);
  const target = useDailyLog(date);
  const original = useDailyLog(initialDate);
  const [texts, setTexts] = useState<Texts>({});
  const dirty = useRef(false);
  const loadedFor = useRef<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [focusedSite, setFocusedSite] = useState<BodySite | null>(null);
  const [showGuide, setShowGuide] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  // Reset when (re)opened for a different entry.
  useEffect(() => {
    if (!open) return;
    setDate(initialDate);
    setConfirmDelete(false);
    setFocusedSite(null);
    setShowGuide(false);
    dirty.current = false;
    loadedFor.current = null;
  }, [open, initialDate]);

  // Prefill from the chosen day once it loads, unless the user has already typed
  // or is moving an existing entry to a different date.
  useEffect(() => {
    if (!open || !target.loaded || loadedFor.current === date) return;
    loadedFor.current = date;
    if (editing && date !== initialDate) return;
    if (!dirty.current) setTexts(toTexts(bodyOf(target.log.metrics)));
  }, [open, date, editing, initialDate, target.loaded, target.log]);

  const shown = BODY_SITES.map((s) => s.id).filter((id) => sites.includes(id) || (texts[id] ?? '') !== '');
  const parsed: BodyMeasurements = {};
  const invalid = new Set<BodySite>();
  for (const [k, t] of Object.entries(texts) as [BodySite, string][]) {
    const n = parseNum(t);
    if (n === undefined) continue;
    if (n < MIN_CM || n > MAX_CM) invalid.add(k);
    else parsed[k] = n;
  }
  const isMove = editing && date !== initialDate;

  const save = () => {
    if (invalid.size) return;
    if (isMove) {
      // Typed values win over anything already logged on the new day.
      target.update((l) => withBody(l, { ...bodyOf(l.metrics), ...parsed }));
      original.update((l) => withBody(l, {}));
    } else {
      target.update((l) => withBody(l, parsed));
    }
    onClose();
  };

  const remove = () => {
    original.update((l) => withBody(l, {}));
    onClose();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const inputs = Array.from(formRef.current?.querySelectorAll<HTMLInputElement>('input[data-site]') ?? []);
    const next = inputs[inputs.indexOf(e.currentTarget) + 1];
    if (next) next.focus();
    else e.currentTarget.blur();
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={editing ? 'Edit measurement' : 'Add measurement'}
      footer={
        <div className="flex gap-2">
          {editing &&
            (confirmDelete ? (
              <Button variant="danger" onClick={remove}>
                Delete {formatUK(initialDate)}
              </Button>
            ) : (
              <Button variant="secondary" onClick={() => setConfirmDelete(true)} aria-label="Delete this entry">
                <Trash2 className="size-4" aria-hidden="true" />
              </Button>
            ))}
          <Button block onClick={save} disabled={invalid.size > 0}>
            Save
          </Button>
        </div>
      }
    >
      <form
        ref={formRef}
        className="flex flex-col gap-3 pt-1"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <TextField
          label="Date"
          type="date"
          max={today}
          value={date}
          onChange={(d) => {
            if (!d) return;
            setDate(d);
          }}
          hint={target.loaded && !dirty.current && Object.keys(bodyOf(target.log.metrics)).length > 0 && !editing ? 'Editing the entry already logged for this day.' : undefined}
        />
        <hr className="border-border/60" />
        {focusedSite && SITE_TIPS[focusedSite] && (
          <p className="rounded-xl bg-surface-2/70 px-3 py-2 text-xs text-muted" role="status">
            <span className="font-semibold text-text">{SITE_LABEL[focusedSite]}:</span> {SITE_TIPS[focusedSite]}
          </p>
        )}
        <div className="grid grid-cols-2 gap-3">
          {shown.map((site) => (
            <NumberField
              key={site}
              data-site={site}
              label={SITE_LABEL[site]}
              unit="cm"
              placeholder="—"
              enterKeyHint="next"
              value={texts[site] ?? ''}
              onFocus={() => setFocusedSite(site)}
              onChange={(t) => {
                dirty.current = true;
                setTexts((prev) => ({ ...prev, [site]: t }));
              }}
              onKeyDown={onKeyDown}
              hint={invalid.has(site) ? `Enter ${MIN_CM}–${MAX_CM} cm` : undefined}
              aria-invalid={invalid.has(site) || undefined}
            />
          ))}
        </div>
        <div className="flex items-start justify-between gap-2 text-xs text-muted">
          <p>Measure first thing in the morning, before eating, with the tape snug but not pressing in. Leave a field blank to skip it.</p>
          <button
            type="button"
            onClick={() => setShowGuide((v) => !v)}
            className="shrink-0 font-medium text-accent"
          >
            {showGuide ? 'Hide guide' : 'Where to measure'}
          </button>
        </div>
        {showGuide && (
          <dl className="grid grid-cols-1 gap-1.5 rounded-xl bg-surface-2/60 p-3 text-xs">
            {shown.map((site) => (
              <div key={site} className="flex gap-2">
                <dt className="w-20 shrink-0 font-semibold text-text">{SITE_LABEL[site]}</dt>
                <dd className="text-muted">{SITE_TIPS[site]}</dd>
              </div>
            ))}
          </dl>
        )}
        {/* Lets the keyboard's Go / Done button submit the form. */}
        <button type="submit" className="hidden" aria-hidden="true" tabIndex={-1} />
      </form>
    </BottomSheet>
  );
}
