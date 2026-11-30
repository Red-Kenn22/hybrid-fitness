import { Check, Plus, RotateCcw, Share2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useSelectedDate } from '../../app/DateProvider';
import { useProfile } from '../../app/StoreProvider';
import { SubScreenHeader } from '../../components/AppShell';
import { BottomSheet } from '../../components/BottomSheet';
import { Button, Chip, cx, EmptyState, IconButton, Segmented, Spinner } from '../../components/ui';
import { formatUK, isDateKey, isoWeekId, mondayOf } from '../../engines/dates';
import { AISLE_LABEL, AISLES, aisleKey, formatQty, shoppingList, shoppingText, type ShoppingItem } from '../../engines/mealPlanner';
import { useAllRecipes, useMealPlan } from '../../hooks/recipes';
import { newId } from '../../lib/ids';
import type { Aisle } from '../../types';
import { isNative, shareText } from '../../native/platform';

/** /food/shopping?week=YYYY-MM-DD — the week's ingredients grouped by aisle, with ticks. */
export default function ShoppingScreen() {
  const { today } = useSelectedDate();
  const [params] = useSearchParams();
  const raw = params.get('week');
  const weekStart = mondayOf(raw && isDateKey(raw) ? raw : today);
  const { plan, loading, update } = useMealPlan(isoWeekId(weekStart), weekStart);
  const { get, loading: recipesLoading } = useAllRecipes();
  const { profile, saveProfile } = useProfile();
  const [hideTicked, setHideTicked] = useState(false);
  const [extra, setExtra] = useState('');
  const [aisleFor, setAisleFor] = useState<ShoppingItem | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2500);
    return () => window.clearTimeout(t);
  }, [toast]);

  const { items, missing } = useMemo(() => shoppingList(plan, get, profile.aisles), [plan, get, profile.aisles]);
  const checked = plan.shopping.checked;
  const extras = plan.shopping.extras;
  const done = items.filter((i) => checked[i.key]).length + extras.filter((e) => e.checked).length;
  const total = items.length + extras.length;

  const setShopping = (fn: (s: typeof plan.shopping) => typeof plan.shopping) => update((p) => ({ ...p, shopping: fn(p.shopping) }));
  const toggle = (key: string) => setShopping((s) => ({ ...s, checked: { ...s.checked, [key]: !s.checked[key] } }));

  const share = async () => {
    const text = shoppingText(`Shopping list, week of ${formatUK(weekStart)}`, items, extras, checked);
    try {
      if (isNative) await shareText('Shopping list', text);
      else if (navigator.share) await navigator.share({ title: 'Shopping list', text });
      else {
        await navigator.clipboard.writeText(text);
        setToast('Copied to clipboard');
      }
    } catch {
      /* share sheet dismissed */
    }
  };

  if (loading || recipesLoading) return <Spinner />;

  return (
    <div className="flex flex-col gap-4">
      <SubScreenHeader
        title="Shopping list"
        fallback="/food?view=plan"
        actions={
          <IconButton label="Share list" onClick={() => void share()} disabled={total === 0}>
            <Share2 className="size-5" />
          </IconButton>
        }
      />
      <p className="-mt-3 text-sm text-muted">
        Week of {formatUK(weekStart)} · {done} of {total} ticked
      </p>

      {total > 0 && (
        <Segmented
          value={hideTicked ? 'hide' : 'all'}
          onChange={(v) => setHideTicked(v === 'hide')}
          options={[
            { value: 'all', label: 'Show all' },
            { value: 'hide', label: 'Hide ticked' },
          ]}
        />
      )}

      {missing.length > 0 && <p className="rounded-xl bg-fat/15 p-3 text-xs">Not included (recipe deleted): {missing.join(', ')}.</p>}

      {items.length === 0 && extras.length === 0 ? (
        <EmptyState title="Nothing to buy yet">Add meals to this week’s plan and their ingredients appear here, grouped by aisle.</EmptyState>
      ) : (
        AISLES.map((a) => {
          const inAisle = items.filter((i) => i.aisle === a.id && !(hideTicked && checked[i.key]));
          if (!inAisle.length) return null;
          return (
            <section key={a.id} aria-labelledby={`aisle-${a.id}`}>
              <h2 id={`aisle-${a.id}`} className="mb-1.5 text-sm font-semibold tracking-wide text-muted uppercase">
                {a.label}
              </h2>
              <ul className="flex flex-col divide-y divide-border/60 overflow-hidden rounded-2xl border border-border/60 bg-surface">
                {inAisle.map((i) => (
                  <li key={i.key} className="flex items-center">
                    <button type="button" role="checkbox" aria-checked={!!checked[i.key]} onClick={() => toggle(i.key)} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 px-3 text-left">
                      <Tick on={!!checked[i.key]} />
                      <span className={cx('min-w-0 flex-1', checked[i.key] && 'text-muted line-through')}>
                        <span className="block truncate">{i.name}</span>
                        <span className="block truncate text-xs text-muted no-underline">{i.usedIn.join(', ')}</span>
                      </span>
                      <span className="shrink-0 text-sm font-semibold tabular-nums">{formatQty(i.grams)}</span>
                    </button>
                    <button type="button" onClick={() => setAisleFor(i)} className="min-h-14 shrink-0 px-3 text-[11px] text-muted" aria-label={`Change aisle for ${i.name}`}>
                      Aisle
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          );
        })
      )}

      <section aria-labelledby="extras-title">
        <h2 id="extras-title" className="mb-1.5 text-sm font-semibold tracking-wide text-muted uppercase">
          Extras
        </h2>
        {extras.filter((e) => !(hideTicked && e.checked)).length > 0 && (
          <ul className="mb-2 flex flex-col divide-y divide-border/60 overflow-hidden rounded-2xl border border-border/60 bg-surface">
            {extras
              .filter((e) => !(hideTicked && e.checked))
              .map((e) => (
                <li key={e.id} className="flex items-center">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={e.checked}
                    onClick={() => setShopping((s) => ({ ...s, extras: s.extras.map((x) => (x.id === e.id ? { ...x, checked: !x.checked } : x)) }))}
                    className="flex min-h-12 min-w-0 flex-1 items-center gap-3 px-3 text-left"
                  >
                    <Tick on={e.checked} />
                    <span className={cx('flex-1', e.checked && 'text-muted line-through')}>{e.name}</span>
                  </button>
                  <IconButton label={`Remove ${e.name}`} onClick={() => setShopping((s) => ({ ...s, extras: s.extras.filter((x) => x.id !== e.id) }))}>
                    <X className="size-4" />
                  </IconButton>
                </li>
              ))}
          </ul>
        )}
        <form
          className="flex gap-2"
          onSubmit={(ev) => {
            ev.preventDefault();
            const name = extra.trim();
            if (!name) return;
            setShopping((s) => ({ ...s, extras: [...s.extras, { id: newId(), name, checked: false }] }));
            setExtra('');
          }}
        >
          <label className="flex min-h-12 flex-1 items-center rounded-xl border border-border bg-surface-2/60 px-3 focus-within:border-accent">
            <span className="sr-only">Add an extra item</span>
            <input value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="Add an item, e.g. bin bags" className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted/70" enterKeyHint="done" />
          </label>
          <Button type="submit" variant="secondary" aria-label="Add item" disabled={!extra.trim()}>
            <Plus className="size-5" aria-hidden="true" />
          </Button>
        </form>
      </section>

      {done > 0 && (
        <Button variant="ghost" block onClick={() => setShopping((s) => ({ checked: {}, extras: s.extras.map((e) => ({ ...e, checked: false })) }))}>
          <RotateCcw className="size-4" aria-hidden="true" /> Untick everything
        </Button>
      )}
      <p className="text-xs text-muted">Quantities are the total for the week’s portions. Round up to pack sizes in store.</p>

      {aisleFor && (
        <BottomSheet open onClose={() => setAisleFor(null)} title={`Aisle for ${aisleFor.name}`}>
          <div className="flex flex-wrap gap-2 pb-3">
            {AISLES.map((a) => (
              <Chip
                key={a.id}
                selected={aisleFor.aisle === a.id}
                onClick={() => {
                  const next: Record<string, Aisle> = { ...profile.aisles, [aisleKey(aisleFor.name)]: a.id };
                  saveProfile({ ...profile, aisles: next });
                  setAisleFor(null);
                  setToast(`${aisleFor.name} → ${AISLE_LABEL[a.id]} (remembered)`);
                }}
              >
                {a.label}
              </Chip>
            ))}
          </div>
        </BottomSheet>
      )}
      {toast && (
        <div
          role="status"
          className="animate-fade fixed inset-x-4 z-50 mx-auto max-w-md rounded-xl bg-text px-4 py-3 text-center text-sm font-medium text-bg shadow-lg"
          style={{ bottom: 'calc(5rem + env(safe-area-inset-bottom))' }}
        >
          {toast}
        </div>
      )}
    </div>
  );
}

function Tick({ on }: { on: boolean }) {
  return (
    <span className={cx('flex size-6 shrink-0 items-center justify-center rounded-md border-2', on ? 'border-accent bg-accent text-accent-ink' : 'border-border')} aria-hidden="true">
      {on && <Check className="size-4" strokeWidth={3} />}
    </span>
  );
}
