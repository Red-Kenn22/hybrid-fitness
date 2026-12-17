import { describe, expect, it } from 'vitest';
import { EXERCISES } from '../data/training';
import { blankCustomProgramme, matchExercise, parseProgrammeImport, parseRepRange } from './workoutImport';

describe('workoutImport', () => {
  it('matches screenshot exercise names and abbreviations to bundled exercises', () => {
    expect(matchExercise('DB Hip Thrust', EXERCISES)?.id).toBe('db-hip-thrust');
    expect(matchExercise('Dumbbell Squat', EXERCISES)?.id).toBe('db-squat');
    expect(matchExercise('DB Bulgarian Split Squat', EXERCISES)?.id).toBe('db-bulgarian-split-squat');
    expect(matchExercise('Low Row Machine (Pronated)', EXERCISES)?.id).toBe('low-row-machine');
    expect(matchExercise('Cable Single Arm Pulldown', EXERCISES)?.id).toBe('cable-single-arm-pulldown');
    expect(matchExercise('Half Kneeling Landmine Press', EXERCISES)?.id).toBe('landmine-press');
    expect(matchExercise('Seated Hip Abduction Machine', EXERCISES)?.id).toBe('seated-abductor-machine');
    expect(matchExercise('Dumbbell Sumo Deadlift', EXERCISES)?.id).toBe('db-sumo-deadlift');
    expect(matchExercise('Totally Fictional Circus Move', EXERCISES)).toBeUndefined();
  });

  it('parses rep ranges from numbers or strings', () => {
    expect(parseRepRange(undefined, undefined, '10-12')).toEqual({ repMin: 10, repMax: 12 });
    expect(parseRepRange(undefined, undefined, '45s')).toEqual({ repMin: 45, repMax: 45 });
    expect(parseRepRange(12, 8)).toEqual({ repMin: 8, repMax: 12 });
  });

  it('parses a multi-day AI screenshot response and tracks unmatched items', () => {
    const draft = parseProgrammeImport(
      {
        name: '3-Day Glute & Full-Body Plan',
        sessionMinutes: 50,
        days: [
          {
            name: 'Day 1 · Glutes & Pull',
            focus: 'Lower body & back',
            exercises: [
              { exerciseId: 'db-hip-thrust', sets: 3, reps: '10-12', restSec: 90, note: 'Pause at top' },
              { name: 'Low Row Machine', sets: 3, repMin: 10, repMax: 12 },
              { name: 'Mystery Machine X', sets: 3, repMin: 12, repMax: 15 },
            ],
          },
          {
            name: 'Day 2 · Hinge & Shoulders',
            exercises: [
              { name: 'Half Kneeling Landmine Press', sets: 3, reps: '8–10' },
              { name: 'Cable Y Raise', sets: 3, repMin: 12, repMax: 15, group: 'A' },
            ],
          },
        ],
      },
      EXERCISES,
    );

    expect(draft.name).toBe('3-Day Glute & Full-Body Plan');
    expect(draft.days).toHaveLength(2);
    expect(draft.days[0]?.exercises.map((e) => e.exerciseId)).toEqual(['db-hip-thrust', 'low-row-machine']);
    expect(draft.days[1]?.exercises[1]?.group).toBe('A');
    expect(draft.unmatchedNames).toEqual(['Mystery Machine X']);
  });

  it('builds a clean blank custom routine', () => {
    const p = blankCustomProgramme('custom-1');
    expect(p.custom).toBe(true);
    expect(p.days).toHaveLength(1);
    expect(p.days[0]?.exercises).toEqual([]);
  });
});
