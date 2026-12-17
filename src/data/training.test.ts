import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { EXERCISES, getExercise, getProgramme, isHomeFriendly, PROGRAMMES, resolveDayExercises, resolveForLocation, swapOptions } from './training';

describe('bundled exercise library', () => {
  it('has unique ids and valid alternatives', () => {
    const ids = EXERCISES.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const e of EXERCISES) {
      for (const alt of e.alts) expect(getExercise(alt), `${e.id} → ${alt}`).toBeDefined();
      expect(e.cues.length, e.id).toBeGreaterThanOrEqual(2);
    }
  });

  it('has a start and finish photo on disk for every exercise', () => {
    for (const e of EXERCISES) {
      expect(e.media, `${e.id} media`).toBeTruthy();
      for (const f of [0, 1]) {
        expect(existsSync(resolve(__dirname, `../../public/exercises/${e.media}/${f}.webp`)), `${e.id} frame ${f}`).toBe(true);
      }
    }
  });

  it('uses valid YouTube ids for every exercise', () => {
    for (const e of EXERCISES) expect(e.youtube, e.id).toMatch(/^[A-Za-z0-9_-]{11}$/);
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

  it('can run every programme at home via swaps with no duplicate exercises in a day', () => {
    for (const p of PROGRAMMES) {
      for (const d of p.days) {
        for (const loc of ['gym', 'home'] as const) {
          const resolved = resolveDayExercises(d.exercises, loc);
          expect(new Set(resolved).size, `${p.id}/${d.id} (${loc})`).toBe(resolved.length);
          if (loc === 'home') {
            for (const id of resolved) {
              const home = getExercise(id);
              expect(home && isHomeFriendly(home), `${p.id}/${d.id}/${id}`).toBe(true);
            }
          }
        }
      }
    }
  });

  it('includes approachable 3-day programmes, 10-min abs and style labels on every programme', () => {
    expect(getProgramme('sculpt-strength-3day')?.days).toHaveLength(3);
    expect(getProgramme('balanced-foundations-3day')?.days).toHaveLength(3);
    expect(getProgramme('core-abs-10min')?.days).toHaveLength(2);
    for (const p of PROGRAMMES) {
      expect(p.style && p.style.trim().length > 0, `${p.id} style`).toBe(true);
    }
  });
});

describe('swaps', () => {
  it('keeps gym exercises at the gym and finds home alternatives', () => {
    expect(resolveForLocation('back-squat', 'gym')).toBe('back-squat');
    expect(resolveForLocation('back-squat', 'home')).toBe('goblet-squat');
    expect(resolveForLocation('lat-pulldown', 'home')).toBe('pull-up');
    expect(resolveForLocation('push-up', 'home')).toBe('push-up');
    expect(swapOptions('lateral-raise', 'home').map((e) => e.id)).toEqual(['band-lateral-raise']);
  });

  it('filters swap options by location', () => {
    expect(swapOptions('bench-press', 'home').map((e) => e.id)).toEqual(['db-bench-press', 'incline-db-press', 'push-up', 'db-floor-press']);
    expect(swapOptions('bench-press', 'gym')).toHaveLength(4);
    expect(swapOptions('back-squat', 'home').map((e) => e.id)).toEqual(['goblet-squat', 'bodyweight-squat']);
  });
});
