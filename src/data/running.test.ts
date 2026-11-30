import { describe, expect, it } from 'vitest';
import { runningMinutes, totalSec } from '../engines/running';
import { ALL_YOGA_VIDEO_IDS, getRunProgramme, RUN_PROGRAMMES, runningSettings, targetsFor, YOGA_PROGRAMME } from './running';

describe('running programmes', () => {
  it('have the advertised number of sessions with unique ids', () => {
    for (const p of RUN_PROGRAMMES) {
      expect(p.sessions).toHaveLength(p.weeks * p.sessionsPerWeek);
      expect(new Set(p.sessions.map((s) => s.id)).size).toBe(p.sessions.length);
      for (const s of p.sessions) {
        expect(s.segments.length).toBeGreaterThan(0);
        expect(s.segments.every((seg) => seg.sec > 0 && Number.isInteger(seg.sec))).toBe(true);
        expect(s.week).toBeGreaterThanOrEqual(1);
        expect(s.week).toBeLessThanOrEqual(p.weeks);
      }
    }
  });

  it('Zero to 5k builds from 7 to 30 minutes of running with cutback weeks and a gentle W1→W2 ramp', () => {
    const p = getRunProgramme('run-zero-5k')!;
    const first = p.sessions[0]!;
    const last = p.sessions[p.sessions.length - 1]!;
    expect(runningMinutes(first.segments)).toBe(7);
    expect(runningMinutes(last.segments)).toBe(30);
    expect(first.segments[0]).toMatchObject({ label: 'Warm-up', intensity: 'walk', sec: 300 });
    const weekTotals = Array.from({ length: p.weeks }, (_, w) =>
      p.sessions.filter((s) => s.week === w + 1).reduce((t, s) => t + runningMinutes(s.segments), 0),
    );
    // W1→W2 jump stays under 30% (previously +59%) and W4 is a cutback week.
    expect(weekTotals[1]! / weekTotals[0]!).toBeLessThan(1.3);
    expect(weekTotals[3]!).toBeLessThan(weekTotals[2]!);
  });

  it('10k includes a W4 cutback, tapers in W8, and uses race10k pace', () => {
    const p = getRunProgramme('run-10k')!;
    const w3Long = p.sessions.filter((s) => s.week === 3)[2]!;
    const w4Long = p.sessions.filter((s) => s.week === 4)[2]!;
    expect(totalSec(w4Long.segments)).toBeLessThan(totalSec(w3Long.segments));
    const w8 = p.sessions.filter((s) => s.week === 8);
    expect(w8[1]?.name).toBe('Shakeout & strides');
    expect(w8[2]?.segments.some((s) => s.intensity === 'race10k')).toBe(true);
  });

  it('half marathon includes W4/W7 cutbacks, peaks near two hours, names W2 intervals properly, and uses raceHalf pace', () => {
    const p = getRunProgramme('run-half')!;
    const longMin = (w: number) => totalSec(p.sessions.filter((s) => s.week === w)[2]!.segments) / 60;
    expect(longMin(4)).toBeLessThan(longMin(3));
    expect(longMin(7)).toBeLessThan(longMin(6));
    const longest = Math.max(...p.sessions.filter((s) => s.name === 'Long run').map((s) => totalSec(s.segments)));
    expect(longest / 60).toBeGreaterThanOrEqual(110);
    expect(Math.max(...p.sessions.map((s) => totalSec(s.segments))) / 60).toBeLessThan(160);
    expect(p.sessions.filter((s) => s.week === 2)[1]?.name).toBe('Intervals');
    expect(p.sessions[p.sessions.length - 1]?.segments.some((s) => s.intensity === 'raceHalf')).toBe(true);
  });
});

describe('yoga programme', () => {
  it('has 12 sessions with valid, verified-format video ids', () => {
    expect(YOGA_PROGRAMME.sessions).toHaveLength(12);
    for (const id of ALL_YOGA_VIDEO_IDS) expect(id).toMatch(/^[A-Za-z0-9_-]{11}$/);
    expect(new Set(YOGA_PROGRAMME.sessions.map((s) => s.id)).size).toBe(12);
  });
});

describe('running settings', () => {
  it('defaults to voice on, normal chat, GPS and effort coaching', () => {
    const s = runningSettings({});
    expect(s).toMatchObject({ voice: true, chattiness: 'normal', mode: 'gps' });
    expect(targetsFor(s)).toBeNull();
    expect(targetsFor({ ...s, raceDistanceM: 5000, raceTimeSec: 1500 })?.easy).toEqual({ min: 375, max: 405 });
  });
});
