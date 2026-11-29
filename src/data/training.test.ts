import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { EXERCISES, getExercise, isHomeFriendly, PROGRAMMES, resolveForLocation, swapOptions } from './training';

describe('bundled exercise library', () => {
  it('has unique ids and valid alternatives', () => {
    const ids = EXERCISES.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const e of EXERCISES) {
      for (const alt of e.alts) expect(getExercise(alt), `${e.id} → ${alt}`).toBeDefined();
      expect(e.cues.length, e.id).toBeGreaterThanOrEqual(2);
    }
  });

  it('has a start and finish photo on disk for every media id', () => {
    for (const e of EXERCISES.filter((x) => x.media)) {
      for (const f of [0, 1]) {
        expect(existsSync(resolve(__dirname, `../../public/exercises/${e.media}/${f}.webp`)), `${e.id} frame ${f}`).toBe(true);
      }
    }
  });

  it('uses valid YouTube ids where present', () => {
    for (const e of EXERCISES.filter((x) => x.youtube)) expect(e.youtube, e.id).toMatch(/^[A-Za-z0-9_-]{11}$/);
  });
});

describe('programmes', () => {
  it('only reference exercises that exist, with sane prescriptions', () => {
    for (const p of PROGRAMMES) {
      expect(p.days.length, p.id).toBeGreaterThan(0);
      for (const d of p.days) {
        for (const rx of d.exercises) {
          expect(getExercise(rx.exerciseId), `${p.id}/${d.id}/${rx.exerciseId}`).toBeDefined();
          expect(rx.repMin).toBeLessThanOrEqual(rx.repMax);
          expect(rx.sets).toBeGreaterThan(0);
        }
      }
    }
  });

  it('can run every programme at home via swaps', () => {
    for (const p of PROGRAMMES) {
      for (const d of p.days) {
        for (const rx of d.exercises) {
          const home = getExercise(resolveForLocation(rx.exerciseId, 'home'));
          expect(home && isHomeFriendly(home), `${p.id}/${d.id}/${rx.exerciseId}`).toBe(true);
        }
      }
    }
  });
});

describe('swaps', () => {
  it('keeps gym exercises at the gym and finds home alternatives', () => {
    expect(resolveForLocation('back-squat', 'gym')).toBe('back-squat');
    expect(resolveForLocation('back-squat', 'home')).toBe('goblet-squat');
    expect(resolveForLocation('lat-pulldown', 'home')).toBe('pull-up');
    expect(resolveForLocation('push-up', 'home')).toBe('push-up');
  });

  it('filters swap options by location', () => {
    expect(swapOptions('bench-press', 'home').map((e) => e.id)).toEqual(['db-bench-press', 'incline-db-press', 'push-up', 'db-floor-press']);
    expect(swapOptions('bench-press', 'gym')).toHaveLength(4);
    expect(swapOptions('back-squat', 'home').map((e) => e.id)).toEqual(['goblet-squat', 'bodyweight-squat']);
  });
});
