import { describe, expect, it } from 'vitest';
import { amrap, beepsCrossed, countdown, emom, emomBeeps, formatClock, secondsLeft } from './timers';

describe('countdown', () => {
  it('derives remaining time from timestamps', () => {
    expect(countdown(10_000, 7_500)).toEqual({ remainingMs: 2_500, done: false });
    expect(countdown(10_000, 12_000)).toEqual({ remainingMs: 0, done: true });
  });

  it('survives a long gap (e.g. screen locked) without drifting', () => {
    const start = 1_000_000;
    expect(countdown(start + 90_000, start + 89_000).remainingMs).toBe(1_000);
  });
});

describe('emom', () => {
  it('tracks the round and time left in it', () => {
    expect(emom(0, 60, 10, 0)).toEqual({ round: 1, totalRounds: 10, roundRemainingMs: 60_000, done: false });
    expect(emom(0, 60, 10, 61_000)).toEqual({ round: 2, totalRounds: 10, roundRemainingMs: 59_000, done: false });
    expect(emom(0, 60, 10, 600_000)).toEqual({ round: 10, totalRounds: 10, roundRemainingMs: 0, done: true });
  });

  it('supports non-60 s intervals', () => {
    expect(emom(0, 30, 4, 95_000)).toMatchObject({ round: 4, roundRemainingMs: 25_000 });
  });

  it('fires the 0 cue on EMOM round rollovers and final completion', () => {
    const nearEndR1 = emom(0, 60, 3, 59_850); // 150 ms left in round 1
    const startR2 = emom(0, 60, 3, 60_050); // 59,950 ms left in round 2
    expect(emomBeeps(nearEndR1, startR2)).toEqual([0]);

    // Delayed tick crossing both 1 s and 0 s into the next round
    const delayedPrev = emom(0, 60, 3, 58_800); // 1,200 ms left in round 1
    expect(emomBeeps(delayedPrev, startR2)).toEqual([1, 0]);

    // Final round completion
    const nearFinal = emom(0, 60, 3, 179_850);
    const done = emom(0, 60, 3, 180_050);
    expect(emomBeeps(nearFinal, done)).toEqual([0]);
  });
});

describe('amrap', () => {
  it('counts up to a cap', () => {
    expect(amrap(0, 600, 120_000)).toEqual({ elapsedMs: 120_000, remainingMs: 480_000, done: false });
    expect(amrap(0, 600, 999_000)).toEqual({ elapsedMs: 600_000, remainingMs: 0, done: true });
  });
});

describe('beeps and formatting', () => {
  it('reports each 3-2-1-0 mark crossed exactly once', () => {
    expect(beepsCrossed(3_400, 2_900)).toEqual([3]);
    expect(beepsCrossed(2_900, 2_100)).toEqual([]);
    expect(beepsCrossed(1_200, 0)).toEqual([1, 0]); // a delayed tick catches up
    expect(beepsCrossed(10_000, 9_000)).toEqual([]);
  });

  it('rounds seconds up and formats clocks', () => {
    expect(secondsLeft(2_100)).toBe(3);
    expect(secondsLeft(0)).toBe(0);
    expect(formatClock(90_000)).toBe('1:30');
    expect(formatClock(5_000)).toBe('0:05');
    expect(formatClock(3_725_000)).toBe('1:02:05');
  });
});
