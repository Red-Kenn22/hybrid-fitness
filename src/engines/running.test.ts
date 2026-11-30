import { describe, expect, it } from 'vitest';
import type { RunSegment } from '../types';
import {
  addFix,
  cuesBetween,
  cueText,
  currentPace,
  emptyTrack,
  formatDuration,
  formatKm,
  formatPace,
  parseDuration,
  haversineM,
  paceNudge,
  paceTargets,
  planCues,
  resumeTrack,
  riegel,
  segmentAt,
  splitPaces,
  spokenDuration,
  spokenPace,
  timeline,
  totalSec,
  type Fix,
} from './running';

const segs: RunSegment[] = [
  { label: 'Warm-up', intensity: 'walk', sec: 300 },
  { label: 'Run 1', intensity: 'easy', sec: 60 },
  { label: 'Recover', intensity: 'walk', sec: 90 },
  { label: 'Run 2', intensity: 'easy', sec: 240 },
  { label: 'Cool-down', intensity: 'walk', sec: 300 },
];

describe('formatting', () => {
  it('formats pace, distance and duration', () => {
    expect(formatPace(342)).toBe('5:42');
    expect(formatPace(null)).toBe('–:––');
    expect(formatKm(5240)).toBe('5.24 km');
    expect(formatKm(21097)).toBe('21.1 km');
    expect(formatDuration(2045)).toBe('34:05');
    expect(formatDuration(3730)).toBe('1:02:10');
  });
  it('writes pace and durations for speech', () => {
    expect(spokenPace(370)).toBe('6 10');
    expect(spokenPace(365)).toBe('6 oh 5');
    expect(spokenPace(360)).toBe('6 minutes');
    expect(spokenDuration(60)).toBe('1 minute');
    expect(spokenDuration(300)).toBe('5 minutes');
    expect(spokenDuration(90)).toBe('90 seconds');
    expect(spokenDuration(210)).toBe('3 and a half minutes');
  });
});

describe('pace targets', () => {
  it('predicts with Riegel', () => {
    expect(Math.round(riegel(1500, 5000, 10000))).toBe(3127);
  });
  it('derives ranges from a 25:00 5k (5:00/km) including Riegel-aligned race paces', () => {
    const t = paceTargets(5000, 1500);
    expect(t.easy).toEqual({ min: 375, max: 405 });
    expect(t.interval?.min).toBe(294);
    expect(t.walk).toBeUndefined();
    // Tempo is faster than easy.
    expect(t.tempo!.max).toBeLessThan(t.easy!.min);
    // Riegel 10k (~313 s/km) and HM (~327 s/km) sit cleanly inside their race pace zones.
    const r10k = riegel(1500, 5000, 10000) / 10;
    const rHalf = riegel(1500, 5000, 21097) / 21.097;
    expect(r10k).toBeGreaterThanOrEqual(t.race10k!.min);
    expect(r10k).toBeLessThanOrEqual(t.race10k!.max);
    expect(rHalf).toBeGreaterThanOrEqual(t.raceHalf!.min);
    expect(rHalf).toBeLessThanOrEqual(t.raceHalf!.max);
  });

  it('keeps easy and jog paces runnable for slower runners (35:00 5k)', () => {
    const slow = paceTargets(5000, 2100); // 7:00/km 5k
    expect(slow.easy!.max).toBeLessThan(540); // under 9:00/km (not brisk walk)
    expect(slow.jog!.max).toBeLessThan(580);
    expect(slow.tempo!.max).toBeLessThan(slow.steady!.min);
    expect(slow.steady!.max).toBeLessThan(slow.easy!.min);
  });
});

describe('timeline and cues', () => {
  const tl = timeline(segs);
  it('lays segments end to end', () => {
    expect(totalSec(segs)).toBe(990);
    expect(tl[3]).toMatchObject({ start: 450, end: 690 });
    expect(segmentAt(tl, 0)?.label).toBe('Warm-up');
    expect(segmentAt(tl, 449)?.label).toBe('Recover');
    expect(segmentAt(tl, 990)).toBeNull();
  });

  it('schedules starts, warnings, countdowns and finish', () => {
    const cues = planCues(tl, 'normal');
    const at = (kind: string, index: number) => cues.filter((c) => c.kind === kind && c.index === index).map((c) => c.at);
    expect(at('start', 1)).toEqual([300]);
    expect(at('countdown', 0)).toEqual([297, 298, 299]);
    expect(at('thirtyLeft', 0)).toEqual([270]);
    expect(at('minuteLeft', 0)).toEqual([240]);
    expect(at('halfway', 3)).toEqual([570]);
    expect(at('thirtyLeft', 4)).toEqual([]); // no "then…" after the last block
    expect(cues[cues.length - 1]).toMatchObject({ kind: 'finish', at: 990 });
  });

  it('is quieter when asked', () => {
    const quiet = planCues(tl, 'quiet');
    expect(quiet.some((c) => c.kind === 'halfway' || c.kind === 'thirtyLeft')).toBe(false);
    expect(quiet.filter((c) => c.kind === 'start')).toHaveLength(5);
  });

  it('picks cues inside a time window (start fires from -1)', () => {
    const cues = planCues(tl, 'normal');
    expect(cuesBetween(cues, -1, 0).map((c) => c.kind)).toEqual(['start']);
    expect(cuesBetween(cues, 296, 300).map((c) => c.kind)).toEqual(['countdown', 'countdown', 'countdown', 'start']);
  });

  it('speaks pace targets when known, effort otherwise', () => {
    const start = { kind: 'start' as const, index: 1, at: 300 };
    expect(cueText(start, tl, paceTargets(5000, 1500))).toBe('Run 1. Easy for 1 minute. Aim for 6 15 to 6 45 per kilometre.');
    expect(cueText(start, tl, null)).toContain('Conversational');
    expect(cueText({ kind: 'thirtyLeft', index: 2, at: 420 }, tl, null)).toBe('Thirty seconds, then easy.');
  });
});

describe('paceNudge', () => {
  const target = { min: 375, max: 405 };
  it('waits for 20 s of drift, then nudges and respects the gap', () => {
    let st = {};
    let r = paceNudge(330, target, st, 0, 'normal');
    expect(r.nudge).toBeNull();
    r = paceNudge(330, target, r.state, 21_000, 'normal');
    expect(r.nudge).toBe('slowDown');
    st = r.state;
    r = paceNudge(330, target, st, 50_000, 'normal');
    expect(r.nudge).toBeNull(); // within 75 s of the last nudge
    r = paceNudge(330, target, r.state, 100_000, 'normal');
    expect(r.nudge).toBe('slowDown');
  });
  it('resets when back on pace and never nudges when quiet', () => {
    let r = paceNudge(450, target, {}, 0, 'normal');
    r = paceNudge(390, target, r.state, 10_000, 'normal');
    r = paceNudge(450, target, r.state, 25_000, 'normal');
    expect(r.nudge).toBeNull(); // drift restarted at 25 s
    r = paceNudge(450, target, r.state, 46_000, 'normal');
    expect(r.nudge).toBe('speedUp');
    expect(paceNudge(450, target, { outSince: 0, outDir: 'slower' }, 60_000, 'quiet').nudge).toBeNull();
  });
});

describe('GPS track', () => {
  // ~0.0001° latitude ≈ 11.1 m.
  const fix = (i: number, t: number, acc = 5): Fix => ({ lat: 51.5 + i * 0.0001, lng: -0.12, acc, t });

  it('measures distance', () => {
    expect(haversineM({ lat: 51.5, lng: -0.12 }, { lat: 51.501, lng: -0.12 })).toBeCloseTo(111.2, 0);
  });

  it('accumulates good fixes and drops bad ones', () => {
    let tr = emptyTrack();
    tr = addFix(tr, fix(0, 0), 0);
    tr = addFix(tr, fix(1, 4000), 4);
    tr = addFix(tr, fix(2, 8000, 80), 8); // poor accuracy
    tr = addFix(tr, fix(50, 9000), 9); // teleport
    tr = addFix(tr, { ...fix(1, 10_000), lat: 51.5001 + 0.00001 }, 10); // 1 m jitter
    expect(tr.distanceM).toBeCloseTo(11.1, 0);
  });

  it('records km splits, route points and pace', () => {
    let tr = emptyTrack();
    // 10 m every 3 s ≈ 5:00/km, for 1.2 km.
    for (let i = 0; i <= 120; i++) tr = addFix(tr, { lat: 51.5 + i * 0.00009, lng: -0.12, acc: 5, t: i * 3000 }, i * 3);
    expect(tr.splits).toHaveLength(1);
    expect(tr.splits[0]!.sec).toBeGreaterThan(290);
    expect(tr.splits[0]!.sec).toBeLessThan(310);
    expect(tr.route.length / 2).toBeGreaterThan(50);
    expect(currentPace(tr, 360_000)).toBeCloseTo(300, -1);
    expect(currentPace(tr, 400_000)).toBeNull(); // no fresh fixes → stopped
  });

  it('interpolates multi-km GPS gaps instead of stamping 0:00/km splits', () => {
    let tr = emptyTrack();
    tr = addFix(tr, { lat: 51.5, lng: -0.12, acc: 5, t: 0 }, 0);
    // ~2.22 km jump over 666 s (~300 s/km)
    tr = addFix(tr, { lat: 51.52, lng: -0.12, acc: 5, t: 666_000 }, 666);
    const paces = splitPaces(tr.splits);
    expect(paces).toHaveLength(2);
    expect(paces[0]!.sec).toBeGreaterThan(280);
    expect(paces[1]!.sec).toBeGreaterThan(280);
  });

  it('does not count distance across a pause', () => {
    let tr = addFix(emptyTrack(), fix(0, 0), 0);
    tr = resumeTrack(addFix(tr, fix(1, 4000), 4));
    tr = addFix(tr, fix(30, 60_000), 5); // walked 300 m while paused
    tr = addFix(tr, fix(31, 64_000), 9);
    expect(tr.distanceM).toBeCloseTo(22.2, 0);
  });

  it('turns cumulative splits into per-km times', () => {
    expect(splitPaces([{ km: 1, sec: 300 }, { km: 2, sec: 610 }])).toEqual([{ km: 1, sec: 300 }, { km: 2, sec: 310 }]);
  });
});

describe('parseDuration', () => {
  it('reads mm:ss, h:mm:ss and bare minutes', () => {
    expect(parseDuration('27:30')).toBe(1650);
    expect(parseDuration('1:55:00')).toBe(6900);
    expect(parseDuration('25')).toBe(1500);
    expect(parseDuration('27.30')).toBe(1650);
    expect(parseDuration('27:75')).toBeNull();
    expect(parseDuration('abc')).toBeNull();
  });
});
