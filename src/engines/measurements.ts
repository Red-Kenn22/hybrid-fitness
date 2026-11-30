import type { BodyMeasurements, BodySettings, BodySite, DailyLog, DailyMetrics, PhotoPose, ProgressPhoto } from '../types';
import { addDays, diffDays } from './dates';

export const BODY_SITES: readonly { id: BodySite; label: string; short: string }[] = [
  { id: 'waist', label: 'Waist', short: 'Waist' },
  { id: 'hips', label: 'Hips', short: 'Hips' },
  { id: 'chest', label: 'Chest', short: 'Chest' },
  { id: 'shoulders', label: 'Shoulders', short: 'Shoulders' },
  { id: 'neck', label: 'Neck', short: 'Neck' },
  { id: 'bicepL', label: 'Left bicep', short: 'L Bicep' },
  { id: 'bicepR', label: 'Right bicep', short: 'R Bicep' },
  { id: 'thighL', label: 'Left thigh', short: 'L Thigh' },
  { id: 'thighR', label: 'Right thigh', short: 'R Thigh' },
  { id: 'calfL', label: 'Left calf', short: 'L Calf' },
  { id: 'calfR', label: 'Right calf', short: 'R Calf' },
];

export const SITE_LABEL = Object.fromEntries(BODY_SITES.map((s) => [s.id, s.label])) as Record<BodySite, string>;
export const SITE_SHORT = Object.fromEntries(BODY_SITES.map((s) => [s.id, s.short])) as Record<BodySite, string>;

export const SITE_TIPS: Partial<Record<BodySite, string>> = {
  waist: 'At the navel, relaxed, after breathing out.',
  hips: 'Widest point of the glutes, feet together.',
  chest: 'Fullest part of the chest, arms relaxed by your sides.',
  shoulders: 'Widest point around both shoulders.',
  neck: 'Mid-neck, just below the larynx.',
  bicepL: 'Midway shoulder to elbow, arm relaxed.',
  bicepR: 'Midway shoulder to elbow, arm relaxed.',
  thighL: 'Widest point, just below the glutes.',
  thighR: 'Widest point, just below the glutes.',
  calfL: 'Widest point, standing.',
  calfR: 'Widest point, standing.',
};

export const DEFAULT_BODY_SETTINGS: BodySettings = {
  sites: ['waist', 'hips', 'chest', 'bicepL', 'bicepR', 'thighL', 'thighR'],
  blurPhotos: false,
};

export const PHOTO_POSES: readonly { id: PhotoPose; label: string }[] = [
  { id: 'front', label: 'Front' },
  { id: 'side', label: 'Side' },
  { id: 'back', label: 'Back' },
];

export function bodySettings(profile: { body?: BodySettings }): BodySettings {
  const b = profile.body;
  if (!b) return DEFAULT_BODY_SETTINGS;
  const sites = BODY_SITES.map((s) => s.id).filter((id) => b.sites.includes(id));
  return { sites: sites.length ? sites : DEFAULT_BODY_SETTINGS.sites, blurPhotos: b.blurPhotos };
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const isSite = (k: string): k is BodySite => BODY_SITES.some((s) => s.id === k);

/** A day's measurements, with the Phase 1 waistCm/hipCm fields folded in. */
export function bodyOf(metrics: DailyMetrics): BodyMeasurements {
  const out: BodyMeasurements = {};
  if (metrics.waistCm) out.waist = metrics.waistCm;
  if (metrics.hipCm) out.hips = metrics.hipCm;
  for (const [k, v] of Object.entries(metrics.body ?? {})) {
    if (isSite(k) && typeof v === 'number' && v > 0) out[k] = v;
  }
  return out;
}

export const hasAnyBody = (b: BodyMeasurements) => Object.keys(b).length > 0;

/**
 * Write a day's measurements (replacing what was there). Values are rounded to 0.1 cm,
 * blanks/zeros dropped, legacy fields removed, and the `hasBody` flag kept in sync.
 */
export function withBody(log: DailyLog, body: BodyMeasurements): DailyLog {
  const clean: BodyMeasurements = {};
  for (const [k, v] of Object.entries(body)) {
    if (isSite(k) && typeof v === 'number' && Number.isFinite(v) && v > 0) clean[k] = round1(v);
  }
  const metrics: DailyMetrics = { ...log.metrics };
  delete metrics.waistCm;
  delete metrics.hipCm;
  const next: DailyLog = { ...log, metrics };
  if (hasAnyBody(clean)) {
    metrics.body = clean;
    next.hasBody = true;
  } else {
    delete metrics.body;
    delete next.hasBody;
  }
  return next;
}

export interface MeasurementEntry {
  date: string;
  values: BodyMeasurements;
}

/** Days with at least one measurement, oldest first. */
export function entriesFrom(logs: readonly DailyLog[]): MeasurementEntry[] {
  return logs
    .map((l) => ({ date: l.date, values: bodyOf(l.metrics) }))
    .filter((e) => hasAnyBody(e.values))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export interface SeriesPoint {
  date: string;
  value: number;
}

export function seriesFor(entries: readonly MeasurementEntry[], site: BodySite): SeriesPoint[] {
  return entries.flatMap((e) => (e.values[site] !== undefined ? [{ date: e.date, value: e.values[site] as number }] : []));
}

/** Window `page` steps back from today: page 0 ends today, page 1 is the previous block, etc. */
export function rangeWindow(today: string, days: number, page = 0): { from: string; to: string } {
  const to = addDays(today, -days * page);
  return { from: addDays(to, -(days - 1)), to };
}

export interface RangeStats {
  /** Points inside the window. */
  points: SeriesPoint[];
  average: number | null;
  /** Last minus first value inside the window (needs two points). */
  change: number | null;
  /** Latest value ever minus first value ever. */
  allTimeChange: number | null;
}

export function rangeStats(series: readonly SeriesPoint[], from: string, to: string): RangeStats {
  const points = series.filter((p) => p.date >= from && p.date <= to);
  const first = points[0];
  const last = points[points.length - 1];
  const everFirst = series[0];
  const everLast = series[series.length - 1];
  return {
    points,
    average: points.length ? round1(points.reduce((s, p) => s + p.value, 0) / points.length) : null,
    change: first && last && points.length > 1 ? round1(last.value - first.value) : null,
    allTimeChange: everFirst && everLast && series.length > 1 ? round1(everLast.value - everFirst.value) : null,
  };
}

/** Least-squares line through (day offset, value) points — the faint trend line on charts. */
export function linearTrend(points: readonly SeriesPoint[]): { slopePerDay: number; at: (date: string) => number } | null {
  if (points.length < 2) return null;
  const origin = points[0]!.date;
  const xs = points.map((p) => diffDays(origin, p.date));
  const ys = points.map((p) => p.value);
  const n = points.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  xs.forEach((x, i) => {
    num += (x - mx) * (ys[i]! - my);
    den += (x - mx) ** 2;
  });
  if (den === 0) return null;
  const slope = num / den;
  const intercept = my - slope * mx;
  return { slopePerDay: slope, at: (date: string) => intercept + slope * diffDays(origin, date) };
}

/** Per-site change versus the most recent earlier entry that recorded that site. */
export function changesSincePrevious(entries: readonly MeasurementEntry[], index: number): BodyMeasurements {
  const current = entries[index];
  if (!current) return {};
  const out: BodyMeasurements = {};
  for (const [k, v] of Object.entries(current.values) as [BodySite, number][]) {
    for (let i = index - 1; i >= 0; i--) {
      const prev = entries[i]!.values[k];
      if (prev !== undefined) {
        out[k] = round1(v - prev);
        break;
      }
    }
  }
  return out;
}

/** Closest entry to `date` within `maxDays` either side (ties go to the earlier entry). */
export function nearestEntry(entries: readonly MeasurementEntry[], date: string, maxDays = 10): MeasurementEntry | null {
  let best: MeasurementEntry | null = null;
  let bestGap = Infinity;
  for (const e of entries) {
    const gap = Math.abs(diffDays(e.date, date));
    if (gap <= maxDays && gap < bestGap) {
      best = e;
      bestGap = gap;
    }
  }
  return best;
}

/** Average weigh-in within ±`halfWindow` days of `date`, or null. */
export function weightNear(logs: readonly DailyLog[], date: string, halfWindow = 3): number | null {
  const from = addDays(date, -halfWindow);
  const to = addDays(date, halfWindow);
  const ws = logs.filter((l) => l.date >= from && l.date <= to && typeof l.metrics.weightKg === 'number').map((l) => l.metrics.weightKg as number);
  return ws.length ? round1(ws.reduce((a, b) => a + b, 0) / ws.length) : null;
}

export const fmtSigned = (n: number, digits = 1) => `${n > 0 ? '+' : n < 0 ? '−' : '±'}${Math.abs(n).toFixed(digits)}`;

/** True if at least one pose has photos on two different dates. */
export function canCompare(photos: readonly Pick<ProgressPhoto, 'pose' | 'date'>[], pose?: PhotoPose): boolean {
  const poses = pose ? [pose] : PHOTO_POSES.map((p) => p.id);
  return poses.some((id) => new Set(photos.filter((p) => p.pose === id).map((p) => p.date)).size > 1);
}

export interface LimbAsymmetry {
  label: string;
  diffCm: number;
  larger: 'L' | 'R' | 'even';
}

export interface BodyRatios {
  /** UK NICE NG246 waist-to-height ratio (healthy guide: < 0.5). */
  whtr?: { value: number; note: string };
  /** Waist-to-hip ratio. */
  whr?: number;
  asymmetries: LimbAsymmetry[];
}

const PAIRS: readonly [BodySite, BodySite, string][] = [
  ['bicepL', 'bicepR', 'Biceps'],
  ['thighL', 'thighR', 'Thighs'],
  ['calfL', 'calfR', 'Calves'],
];

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Compute WHtR (UK NICE <0.5 guide), WHR, and left/right limb differences from latest measurements. */
export function bodyRatios(values: BodyMeasurements, heightCm?: number): BodyRatios {
  const out: BodyRatios = { asymmetries: [] };
  if (values.waist && heightCm && heightCm > 0) {
    const value = round2(values.waist / heightCm);
    const note = value < 0.5 ? 'Healthy range (< 0.5)' : value < 0.6 ? 'Above 0.5 NICE guide' : 'Well above 0.5 NICE guide';
    out.whtr = { value, note };
  }
  if (values.waist && values.hips) {
    out.whr = round2(values.waist / values.hips);
  }
  for (const [left, right, label] of PAIRS) {
    const l = values[left];
    const r = values[right];
    if (l !== undefined && r !== undefined) {
      const diffCm = round1(Math.abs(r - l));
      out.asymmetries.push({ label, diffCm, larger: diffCm === 0 ? 'even' : r > l ? 'R' : 'L' });
    }
  }
  return out;
}
