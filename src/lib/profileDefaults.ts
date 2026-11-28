import { ageOn, calculateTargets, DEFAULT_PROTEIN_PER_KG } from '../engines/macros';
import type { Biometrics, HabitConfig, MacroTargets, UserProfile } from '../types';

export const SUGGESTED_HABITS: HabitConfig[] = [
  { id: 'protein', label: 'Hit protein target' },
  { id: 'water', label: 'Drink 2.5 L water' },
  { id: 'sleep', label: '7+ hours sleep' },
  { id: 'mobility', label: '10 min mobility' },
  { id: 'creatine', label: 'Creatine' },
  { id: 'veg', label: '5 portions fruit & veg' },
  { id: 'noAlcohol', label: 'No alcohol' },
  { id: 'steps', label: 'Hit step goal' },
];

export const DEFAULT_BIOMETRICS: Biometrics = {
  sex: 'female',
  birthDate: '1995-01-01',
  heightCm: 168,
  weightKg: 70,
  activity: 'moderate',
  goal: 'maintain',
  proteinPerKg: DEFAULT_PROTEIN_PER_KG,
};

export function targetsFor(b: Biometrics, on: Date = new Date()): MacroTargets {
  const { bmr: _b, tdee: _t, ...targets } = calculateTargets({
    sex: b.sex,
    weightKg: b.weightKg,
    heightCm: b.heightCm,
    age: ageOn(b.birthDate, on),
    activity: b.activity,
    goal: b.goal,
    proteinPerKg: b.proteinPerKg,
  });
  return targets;
}

export function blankProfile(uid: string, displayName: string): UserProfile {
  const now = Date.now();
  return {
    uid,
    displayName,
    onboarded: false,
    biometrics: { ...DEFAULT_BIOMETRICS },
    targets: targetsFor(DEFAULT_BIOMETRICS),
    targetsOverridden: false,
    habitsConfig: SUGGESTED_HABITS.slice(0, 4),
    cycleSettings: { enabled: false, defaultCycleLength: 28, defaultPeriodLength: 5 },
    activeProgrammes: [],
    createdAt: now,
    updatedAt: now,
  };
}
