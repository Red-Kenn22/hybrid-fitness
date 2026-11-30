import { ChevronLeft, ChevronRight, Plus, Ruler, SlidersHorizontal } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSelectedDate } from '../../../app/DateProvider';
import { useProfile } from '../../../app/StoreProvider';
import { SubScreenHeader } from '../../../components/AppShell';
import { Button, Card, cx, EmptyState, IconButton, SectionTitle, Segmented, Spinner } from '../../../components/ui';
import { formatUK, weekdayShort } from '../../../engines/dates';
import {
  BODY_SITES,
  bodyRatios,
  bodySettings,
  changesSincePrevious,
  fmtSigned,
  rangeStats,
  rangeWindow,
  seriesFor,
  SITE_LABEL,
  SITE_SHORT,
  type MeasurementEntry,
} from '../../../engines/measurements';
import { useMeasurements } from '../../../hooks/body';
import type { BodySite } from '../../../types';
import { MeasurementChart } from './MeasurementChart';
import { MeasurementSheet } from './MeasurementSheet';
import { SitesSheet } from './SitesSheet';

type Range = '7' | '30' | '90' | '365';
const HISTORY_PAGE = 10;

export default function MeasurementsScreen() {
  const { today } = useSelectedDate();
  const { profile } = useProfile();
  const { sites } = bodySettings(profile);
  const { logs, entries } = useMeasurements();
  const [range, setRange] = useState<Range>('90');
  const [page, setPage] = useState(0);
  const [site, setSite] = useState<BodySite>(sites[0] ?? 'waist');
  const [sheet, setSheet] = useState<{ date: string; editing: boolean } | null>(null);
  const [sitesOpen, setSitesOpen] = useState(false);
  const [historyCount, setHistoryCount] = useState(HISTORY_PAGE);

  const activeSite = sites.includes(site) ? site : (sites[0] ?? 'waist');
  const days = Number(range);
  const { from, to } = rangeWindow(today, days, page);
  const series = useMemo(() => seriesFor(entries, activeSite), [entries, activeSite]);
  const stats = rangeStats(series, from, to);
  const latestBySite = useMemo(() => {
    const out: Partial<Record<BodySite, number>> = {};
    for (const e of entries) Object.assign(out, e.values);
    return out;
  }, [entries]);
  const ratios = useMemo(() => bodyRatios(latestBySite, profile.biometrics.heightCm), [latestBySite, profile.biometrics.heightCm]);
  const hasRatios = Boolean(ratios.whtr || ratios.whr || ratios.asymmetries.length);
  // Older windows only exist if there's data before this one.
  const hasOlder = entries.length > 0 && entries[0]!.date < from;

  return (
    <div className="flex flex-col gap-4">
      <SubScreenHeader
        title="Body measurements"
        fallback="/progress"
        actions={
          <IconButton label="Choose measurement areas" onClick={() => setSitesOpen(true)}>
            <SlidersHorizontal className="size-5" />
          </IconButton>
        }
      />

      <Segmented
        value={range}
        onChange={(r) => {
          setRange(r);
          setPage(0);
        }}
        options={[
          { value: '7', label: '7 days' },
          { value: '30', label: '30 days' },
          { value: '90', label: '90 days' },
          { value: '365', label: '365 days' },
        ]}
      />

      <div className="-mt-1 flex items-center gap-1">
        <IconButton label="Previous period" onClick={() => setPage((p) => p + 1)} disabled={!hasOlder}>
          <ChevronLeft className="size-5" />
        </IconButton>
        <p className="flex-1 text-center text-sm font-medium tabular-nums">
          {formatUK(from)} – {formatUK(to)}
        </p>
        <IconButton label="Next period" onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={page === 0}>
          <ChevronRight className="size-5" />
        </IconButton>
      </div>

      {logs === null ? (
        <Spinner />
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2">
            <Stat label="Average" value={stats.average?.toFixed(1)} />
            <Stat label="Change" value={stats.change !== null ? fmtSigned(stats.change) : undefined} />
            <Stat label="All-time change" value={stats.allTimeChange !== null ? fmtSigned(stats.allTimeChange) : undefined} />
          </div>

          <Card>
            {stats.points.length === 0 ? (
              <EmptyState icon={<Ruler className="size-8" />} title={`No ${SITE_LABEL[activeSite].toLowerCase()} measurements in this period`}>
                {entries.length === 0 ? 'Add your first measurement below.' : 'Try a longer range or step back a period.'}
              </EmptyState>
            ) : (
              <MeasurementChart points={stats.points} from={from} to={to} label={SITE_LABEL[activeSite]} />
            )}
          </Card>

          <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none]">
            <div className="flex w-max gap-2" role="tablist" aria-label="Measurement area">
              {sites.map((id) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={id === activeSite}
                  onClick={() => setSite(id)}
                  className={cx(
                    'flex min-h-14 min-w-20 flex-col items-center justify-center rounded-2xl border px-3 py-1.5 transition active:scale-95',
                    id === activeSite ? 'border-accent bg-accent/15 text-text' : 'border-border/60 bg-surface text-muted',
                  )}
                >
                  <span className="text-sm font-semibold">{SITE_SHORT[id]}</span>
                  <span className="text-xs tabular-nums">{latestBySite[id] !== undefined ? `${latestBySite[id]} cm` : '—'}</span>
                </button>
              ))}
            </div>
          </div>

          <Button block onClick={() => setSheet({ date: today, editing: false })}>
            <Plus className="size-5" aria-hidden="true" /> Add measurement
          </Button>

          {hasRatios && (
            <Card className="flex flex-col gap-2">
              <SectionTitle>Ratios &amp; symmetry</SectionTitle>
              <dl className="grid grid-cols-2 gap-3 text-sm">
                {ratios.whtr && (
                  <div className="rounded-xl bg-surface-2/60 p-3">
                    <dt className="text-xs text-muted">Waist-to-height</dt>
                    <dd className="text-lg font-bold tabular-nums">{ratios.whtr.value.toFixed(2)}</dd>
                    <dd className="text-[11px] text-muted">{ratios.whtr.note}</dd>
                  </div>
                )}
                {ratios.whr !== undefined && (
                  <div className="rounded-xl bg-surface-2/60 p-3">
                    <dt className="text-xs text-muted">Waist-to-hip</dt>
                    <dd className="text-lg font-bold tabular-nums">{ratios.whr.toFixed(2)}</dd>
                    <dd className="text-[11px] text-muted">Latest waist / hips</dd>
                  </div>
                )}
              </dl>
              {ratios.asymmetries.length > 0 && (
                <ul className="flex flex-wrap gap-2 pt-1 text-xs text-muted">
                  {ratios.asymmetries.map((a) => (
                    <li key={a.label} className="rounded-full bg-surface-2 px-2.5 py-1 tabular-nums">
                      <span className="font-medium text-text">{a.label}:</span>{' '}
                      {a.larger === 'even' ? 'even' : `${a.larger} +${a.diffCm.toFixed(1)} cm`}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}

          {entries.length > 0 && (
            <section aria-labelledby="history-title" className="flex flex-col gap-3">
              <h2 id="history-title" className="text-sm font-semibold tracking-wide text-muted uppercase">
                History
              </h2>
              {[...entries]
                .map((e, i) => ({ e, i }))
                .reverse()
                .slice(0, historyCount)
                .map(({ e, i }) => (
                  <HistoryCard
                    key={e.date}
                    entry={e}
                    changes={changesSincePrevious(entries, i)}
                    sites={sites}
                    onEdit={() => setSheet({ date: e.date, editing: true })}
                  />
                ))}
              {entries.length > historyCount && (
                <Button variant="secondary" onClick={() => setHistoryCount((n) => n + HISTORY_PAGE)}>
                  Show older
                </Button>
              )}
            </section>
          )}
        </>
      )}

      {sheet && (
        <MeasurementSheet
          open
          onClose={() => setSheet(null)}
          initialDate={sheet.date}
          editing={sheet.editing}
          sites={sites}
          today={today}
        />
      )}
      {sitesOpen && <SitesSheet onClose={() => setSitesOpen(false)} />}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | undefined }) {
  return (
    <Card className="px-3 py-3 text-center">
      <p className="text-xl font-extrabold tabular-nums">
        {value ?? '—'}
        {value && <span className="ml-0.5 text-xs font-medium text-muted">cm</span>}
      </p>
      <p className="mt-1 text-[11px] font-medium text-muted">{label}</p>
    </Card>
  );
}

function HistoryCard({
  entry,
  changes,
  sites,
  onEdit,
}: {
  entry: MeasurementEntry;
  changes: Partial<Record<BodySite, number>>;
  sites: BodySite[];
  onEdit: () => void;
}) {
  // Enabled sites first (in order), then any hidden site that has a value that day.
  const ids = BODY_SITES.map((s) => s.id).filter((id) => entry.values[id] !== undefined);
  const ordered = [...ids.filter((id) => sites.includes(id)), ...ids.filter((id) => !sites.includes(id))];
  return (
    <button type="button" onClick={onEdit} className="block w-full text-left" aria-label={`Edit measurements for ${formatUK(entry.date)}`}>
      <Card className="transition active:scale-[0.99]">
        <p className="border-b border-border/60 pb-2">
          <span className="font-semibold">{weekdayShort(entry.date)}</span>{' '}
          <span className="text-muted tabular-nums">{formatUK(entry.date)}</span>
        </p>
        <dl className="mt-3 grid grid-cols-3 gap-x-3 gap-y-3">
          {ordered.map((id) => {
            const delta = changes[id];
            return (
              <div key={id}>
                <dt className="text-xs text-muted">{SITE_SHORT[id]}</dt>
                <dd className="tabular-nums">
                  <span className="font-semibold">{entry.values[id]}</span> <span className="text-xs text-muted">cm</span>
                  {delta !== undefined && delta !== 0 && (
                    <span className="ml-1 text-[11px] text-muted">{fmtSigned(delta)}</span>
                  )}
                </dd>
              </div>
            );
          })}
        </dl>
      </Card>
    </button>
  );
}
