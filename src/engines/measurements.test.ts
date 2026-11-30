import { describe, expect, it } from 'vitest';
import { emptyLog } from '../lib/dailyLog';
import type { DailyLog } from '../types';
import {
  bodyOf,
  bodyRatios,
  bodySettings,
  canCompare,
  changesSincePrevious,
  DEFAULT_BODY_SETTINGS,
  entriesFrom,
  fmtSigned,
  linearTrend,
  nearestEntry,
  rangeStats,
  rangeWindow,
  seriesFor,
  weightNear,
  withBody,
} from './measurements';

const log = (date: string, metrics: DailyLog['metrics'] = {}): DailyLog => ({ ...emptyLog(date), metrics });

describe('bodyOf', () => {
  it('folds legacy waistCm / hipCm into the new shape', () => {
    expect(bodyOf({ waistCm: 80, hipCm: 99 })).toEqual({ waist: 80, hips: 99 });
  });
  it('prefers new values over legacy and drops junk', () => {
    expect(bodyOf({ waistCm: 80, body: { waist: 79.5, chest: 0, thighL: 56 } })).toEqual({ waist: 79.5, thighL: 56 });
  });
});

describe('withBody', () => {
  it('rounds, strips legacy fields and sets hasBody', () => {
    const next = withBody(log('2026-11-01', { weightKg: 70, waistCm: 80 }), { waist: 79.46, hips: undefined, chest: 92 });
    expect(next.metrics).toEqual({ weightKg: 70, body: { waist: 79.5, chest: 92 } });
    expect(next.hasBody).toBe(true);
  });
  it('clears body and the flag when everything is blank', () => {
    const next = withBody({ ...log('2026-11-01', { body: { waist: 80 } }), hasBody: true }, {});
    expect(next.metrics.body).toBeUndefined();
    expect(next.hasBody).toBeUndefined();
  });
});

describe('series and stats', () => {
  const logs = [
    log('2026-11-20', { body: { waist: 81 } }),
    log('2026-01-10', { waistCm: 85 }),
    log('2026-11-01', { weightKg: 70 }),
    log('2026-10-01', { body: { waist: 82, hips: 100 } }),
    log('2026-11-27', { body: { waist: 80.2 } }),
  ];
  const entries = entriesFrom(logs);
  const waist = seriesFor(entries, 'waist');

  it('keeps measured days only, oldest first', () => {
    expect(entries.map((e) => e.date)).toEqual(['2026-01-10', '2026-10-01', '2026-11-20', '2026-11-27']);
  });

  it('builds paged windows ending today', () => {
    expect(rangeWindow('2026-11-29', 7)).toEqual({ from: '2026-11-23', to: '2026-11-29' });
    expect(rangeWindow('2026-11-29', 7, 1)).toEqual({ from: '2026-11-16', to: '2026-11-22' });
  });

  it('computes average, in-window change and all-time change', () => {
    const s = rangeStats(waist, '2026-10-31', '2026-11-29');
    expect(s.points.map((p) => p.value)).toEqual([81, 80.2]);
    expect(s.average).toBe(80.6);
    expect(s.change).toBe(-0.8);
    expect(s.allTimeChange).toBe(-4.8);
  });

  it('returns nulls when there is not enough data', () => {
    const s = rangeStats(waist, '2026-11-23', '2026-11-29');
    expect(s.average).toBe(80.2);
    expect(s.change).toBeNull();
    expect(rangeStats([], '2026-11-01', '2026-11-29').allTimeChange).toBeNull();
  });

  it('reports change versus the previous entry that has the same site', () => {
    expect(changesSincePrevious(entries, 2)).toEqual({ waist: -1 });
    expect(changesSincePrevious(entries, 0)).toEqual({});
  });

  it('finds the nearest entry within a window', () => {
    expect(nearestEntry(entries, '2026-11-23')?.date).toBe('2026-11-20');
    expect(nearestEntry(entries, '2026-11-24')?.date).toBe('2026-11-27');
    expect(nearestEntry(entries, '2026-06-01')).toBeNull();
  });
});

describe('linearTrend', () => {
  it('fits a straight line', () => {
    const t = linearTrend([
      { date: '2026-11-01', value: 80 },
      { date: '2026-11-11', value: 79 },
      { date: '2026-11-21', value: 78 },
    ]);
    expect(t?.slopePerDay).toBeCloseTo(-0.1);
    expect(t?.at('2026-11-06')).toBeCloseTo(79.5);
  });
  it('needs two distinct days', () => {
    expect(linearTrend([{ date: '2026-11-01', value: 80 }])).toBeNull();
  });
});

describe('helpers', () => {
  it('averages weigh-ins around a date', () => {
    const logs = [log('2026-11-01', { weightKg: 70 }), log('2026-11-03', { weightKg: 69 }), log('2026-11-09', { weightKg: 60 })];
    expect(weightNear(logs, '2026-11-02')).toBe(69.5);
    expect(weightNear(logs, '2026-11-20')).toBeNull();
  });
  it('falls back to default sites and keeps canonical order', () => {
    expect(bodySettings({})).toEqual(DEFAULT_BODY_SETTINGS);
    expect(bodySettings({ body: { sites: ['chest', 'waist'], blurPhotos: true } }).sites).toEqual(['waist', 'chest']);
  });
  it('formats signed numbers', () => {
    expect(fmtSigned(-1.04)).toBe('−1.0');
    expect(fmtSigned(2)).toBe('+2.0');
    expect(fmtSigned(0)).toBe('±0.0');
  });
  it('computes UK NICE waist-to-height ratio, waist-to-hip ratio, and L/R asymmetry', () => {
    const r = bodyRatios({ waist: 80, hips: 100, bicepL: 34, bicepR: 35.2, thighL: 56, thighR: 56 }, 175);
    expect(r.whtr).toEqual({ value: 0.46, note: 'Healthy range (< 0.5)' });
    expect(r.whr).toBe(0.8);
    expect(r.asymmetries).toEqual([
      { label: 'Biceps', diffCm: 1.2, larger: 'R' },
      { label: 'Thighs', diffCm: 0, larger: 'even' },
    ]);
    expect(bodyRatios({ waist: 95 }, 175).whtr?.note).toContain('Above 0.5');
  });
});

describe('canCompare', () => {
  it('needs two dates for the same pose', () => {
    const ph = (pose: 'front' | 'side' | 'back', date: string) => ({ pose, date });
    expect(canCompare([ph('front', '2026-10-01'), ph('side', '2026-11-01')])).toBe(false);
    expect(canCompare([ph('front', '2026-10-01'), ph('front', '2026-10-01')])).toBe(false);
    expect(canCompare([ph('front', '2026-10-01'), ph('front', '2026-11-01')])).toBe(true);
    expect(canCompare([ph('front', '2026-10-01'), ph('front', '2026-11-01')], 'back')).toBe(false);
  });
});
