import { Camera, ChevronRight, Columns2, Images, Ruler } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useProfile } from '../../app/StoreProvider';
import { Button, Card, SectionTitle } from '../../components/ui';
import { formatUK } from '../../engines/dates';
import { bodySettings, canCompare, fmtSigned, seriesFor, SITE_SHORT } from '../../engines/measurements';
import { useMeasurements, usePhotos } from '../../hooks/body';
import { PhotoThumb } from './photos/PhotoThumb';

/** Progress-tab summary linking to the full Body measurements screen. */
export function BodySummaryCard() {
  const { profile } = useProfile();
  const { sites } = bodySettings(profile);
  const { entries } = useMeasurements();
  const latest = entries[entries.length - 1];
  const shown = sites.filter((s) => latest?.values[s] !== undefined).slice(0, 3);

  return (
    <Link to="/progress/measurements" className="block" aria-label="Open body measurements">
      <Card className="transition active:scale-[0.99]">
        <SectionTitle action={<ChevronRight className="size-5 text-muted" aria-hidden="true" />}>Body measurements</SectionTitle>
        {!latest ? (
          <p className="flex items-center gap-2 text-sm text-muted">
            <Ruler className="size-4 shrink-0" aria-hidden="true" /> Track waist, hips, chest, arms and thighs over time.
          </p>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-2">
              {shown.map((s) => {
                const series = seriesFor(entries, s);
                const first = series[0];
                const last = series[series.length - 1];
                return (
                  <div key={s}>
                    <p className="text-xs text-muted">{SITE_SHORT[s]}</p>
                    <p className="text-lg font-bold tabular-nums">
                      {last?.value} <span className="text-xs font-medium text-muted">cm</span>
                    </p>
                    {first && last && series.length > 1 && (
                      <p className="text-[11px] text-muted tabular-nums">{fmtSigned(last.value - first.value)} all time</p>
                    )}
                  </div>
                );
              })}
            </div>
            <p className="mt-3 text-xs text-muted">Last measured {formatUK(latest.date)}</p>
          </>
        )}
      </Card>
    </Link>
  );
}

/** Progress-tab summary: latest photos + shortcuts to camera and compare. */
export function PhotosSummaryCard() {
  const { profile } = useProfile();
  const { blurPhotos } = bodySettings(profile);
  const photos = usePhotos();
  const navigate = useNavigate();
  const latest = (photos ?? []).slice(0, 3);

  return (
    <Card>
      <SectionTitle
        action={
          <Link to="/progress/photos" className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm text-muted hover:text-text">
            All photos <ChevronRight className="size-4" aria-hidden="true" />
          </Link>
        }
      >
        Progress photos
      </SectionTitle>
      {latest.length === 0 ? (
        <p className="mb-3 flex items-center gap-2 text-sm text-muted">
          <Images className="size-4 shrink-0" aria-hidden="true" /> Front, side and back photos every few weeks show changes the scale misses.
        </p>
      ) : (
        <div className="mb-3 grid grid-cols-3 gap-2">
          {latest.map((p) => (
            <PhotoThumb key={p.id} photo={p} blur={blurPhotos} onClick={() => navigate('/progress/photos')} />
          ))}
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" onClick={() => navigate('/progress/photos/camera')}>
          <Camera className="size-4" aria-hidden="true" /> Take photos
        </Button>
        <Button variant="secondary" disabled={!photos || !canCompare(photos)} onClick={() => navigate('/progress/photos/compare')}>
          <Columns2 className="size-4" aria-hidden="true" /> Compare
        </Button>
      </div>
    </Card>
  );
}
