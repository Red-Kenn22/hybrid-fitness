import type { ActivityLevel, Goal, MacroTargets, Macros, NutrientsPer100g, Sex } from '../types';
import { addDays, diffDays } from './dates';

export const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  very: 1.725,
  athlete: 1.9,
};

export const ACTIVITY_LABELS: Record<ActivityLevel, { label: string; hint: string }> = {
  sedentary: { label: 'Sedentary', hint: 'Desk job, little exercise' },
  light: { label: 'Lightly active', hint: '1–3 sessions a week' },
  moderate: { label: 'Moderately active', hint: '3–5 sessions a week' },
  very: { label: 'Very active', hint: '6–7 sessions a week' },
  athlete: { label: 'Athlete', hint: 'Twice-daily training or physical job' },
};

export const GOAL_MODIFIERS: Record<Goal, number> = {
  fatLossAggressive: -0.2,
  fatLoss: -0.15,
  maintain: 0,
  leanBulk: 0.1,
};

export const GOAL_LABELS: Record<Goal, { label: string; hint: string }> = {
  fatLossAggressive: { label: 'Fat loss (faster)', hint: '−20% from maintenance' },
  fatLoss: { label: 'Fat loss', hint: '−15% from maintenance' },
  maintain: { label: 'Maintain', hint: 'Eat at maintenance' },
  leanBulk: { label: 'Lean bulk', hint: '+10% above maintenance' },
};

export const DEFAULT_PROTEIN_PER_KG = 1.8;
export const FAT_FLOOR_PER_KG = 0.7;
/** Share of calories given to fat before applying the 0.7 g/kg floor. */
export const FAT_SHARE_OF_KCAL = 0.25;

export function ageOn(birthDate: string, on: Date = new Date()): number {
  const [y, m, d] = birthDate.split('-').map(Number);
  if (!y || !m || !d) return 0;
  let age = on.getFullYear() - y;
  const beforeBirthday = on.getMonth() + 1 < m || (on.getMonth() + 1 === m && on.getDate() < d);
  if (beforeBirthday) age -= 1;
  return age;
}

/** Mifflin-St Jeor BMR in kcal/day. */
export function bmrMifflinStJeor(p: { sex: Sex; weightKg: number; heightCm: number; age: number }): number {
  return 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age + (p.sex === 'male' ? 5 : -161);
}

export function tdee(bmr: number, activity: ActivityLevel): number {
  return bmr * ACTIVITY_MULTIPLIERS[activity];
}

export interface TargetInput {
  sex: Sex;
  weightKg: number;
  heightCm: number;
  age: number;
  activity: ActivityLevel;
  goal: Goal;
  proteinPerKg?: number;
}

export interface TargetResult extends MacroTargets {
  bmr: number;
  tdee: number;
}

export function calculateTargets(input: TargetInput): TargetResult {
  const bmr = bmrMifflinStJeor(input);
  const maintenance = tdee(bmr, input.activity);
  const kcal = Math.round(maintenance * (1 + GOAL_MODIFIERS[input.goal]));

  const proteinG = Math.round(input.weightKg * (input.proteinPerKg ?? DEFAULT_PROTEIN_PER_KG));
  const fatFloor = input.weightKg * FAT_FLOOR_PER_KG;
  const fatG = Math.round(Math.max(fatFloor, (kcal * FAT_SHARE_OF_KCAL) / 9));
  const carbsG = Math.max(0, Math.round((kcal - proteinG * 4 - fatG * 9) / 4));

  return {
    bmr: Math.round(bmr),
    tdee: Math.round(maintenance),
    kcal,
    proteinG,
    carbsG,
    fatG,
    fibreG: 30, // UK SACN adult recommendation
    waterMl: Math.round((input.weightKg * 35) / 250) * 250,
    steps: 8000,
  };
}

export const ZERO_MACROS: Macros = { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, fibreG: 0 };

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Macros for a given weight of a food stored per 100 g. */
export function macrosForGrams(per100g: NutrientsPer100g, grams: number): Macros {
  const f = grams / 100;
  return {
    kcal: Math.round(per100g.kcal * f),
    proteinG: round1(per100g.proteinG * f),
    carbsG: round1(per100g.carbsG * f),
    fatG: round1(per100g.fatG * f),
    fibreG: round1(per100g.fibreG * f),
  };
}

export function sumMacros(items: readonly Macros[]): Macros {
  const t = items.reduce<Macros>(
    (acc, m) => ({
      kcal: acc.kcal + (m.kcal || 0),
      proteinG: acc.proteinG + (m.proteinG || 0),
      carbsG: acc.carbsG + (m.carbsG || 0),
      fatG: acc.fatG + (m.fatG || 0),
      fibreG: acc.fibreG + (m.fibreG || 0),
    }),
    { ...ZERO_MACROS },
  );
  return {
    kcal: Math.round(t.kcal),
    proteinG: round1(t.proteinG),
    carbsG: round1(t.carbsG),
    fatG: round1(t.fatG),
    fibreG: round1(t.fibreG),
  };
}

/** Scale a snapshotted entry proportionally (e.g. 150 g → 200 g). */
export function scaleMacros(m: Macros, factor: number): Macros {
  return {
    kcal: Math.round(m.kcal * factor),
    proteinG: round1(m.proteinG * factor),
    carbsG: round1(m.carbsG * factor),
    fatG: round1(m.fatG * factor),
    fibreG: round1(m.fibreG * factor),
  };
}

/** Energy implied by macros (Atwater 4/4/9). */
export function kcalFromMacros(p: { proteinG: number; carbsG: number; fatG: number }): number {
  return Math.round(p.proteinG * 4 + p.carbsG * 4 + p.fatG * 9);
}

export interface WeightPoint {
  date: string;
  value: number;
}

export interface TrendPoint extends WeightPoint {
  /** Mean of all readings within the trailing window ending on `date`. */
  avg: number;
}

/**
 * Trailing calendar-window average (default 7 days). Missing days are skipped rather
 * than treated as zero, so a gap in weigh-ins doesn't drag the trend down.
 */
export function rollingAverage(points: readonly WeightPoint[], windowDays = 7): TrendPoint[] {
  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date));
  return sorted.map((p) => {
    const windowStart = addDays(p.date, -(windowDays - 1));
    const inWindow = sorted.filter((q) => q.date >= windowStart && q.date <= p.date);
    const avg = inWindow.reduce((s, q) => s + q.value, 0) / inWindow.length;
    return { ...p, avg: Math.round(avg * 100) / 100 };
  });
}

/** kg per week change between the first and last trend values. */
export function weeklyRateOfChange(trend: readonly TrendPoint[]): number | null {
  const first = trend[0];
  const last = trend[trend.length - 1];
  if (!first || !last || first.date === last.date) return null;
  const days = diffDays(first.date, last.date);
  return Math.round(((last.avg - first.avg) / days) * 7 * 100) / 100;
}

export const MIN_ADULT_KCAL_FEMALE = 1200;
export const MIN_ADULT_KCAL_MALE = 1500;

/**
 * Non-blocking coaching notes for calculated macro targets (adolescent caution, below-BMR /
 * low energy availability risk, low carbs for active training, high-BMI protein scaling).
 */
export function targetWarnings(input: TargetInput, result: TargetResult): string[] {
  const warnings: string[] = [];
  const isDeficit = input.goal === 'fatLoss' || input.goal === 'fatLossAggressive';

  if (input.age > 0 && input.age < 18 && isDeficit) {
    warnings.push(
      'Mifflin-St Jeor is designed for adults (18+). Calorie deficits aren’t recommended while still growing — consider Maintenance or speaking with a healthcare professional.',
    );
  }

  const floor = input.sex === 'male' ? MIN_ADULT_KCAL_MALE : MIN_ADULT_KCAL_FEMALE;
  if (result.kcal < result.bmr || result.kcal < floor) {
    warnings.push(
      `This target (${result.kcal} kcal) sits below your estimated BMR (${result.bmr} kcal) or general adult floor (${floor} kcal). Very low energy intake can impair recovery, hormones and performance.`,
    );
  }

  if (input.activity !== 'sedentary' && input.weightKg > 0 && result.carbsG / input.weightKg < 2) {
    warnings.push(
      `Carbs are under 2 g/kg (${result.carbsG} g). Hybrid training relies on glycogen — consider a gentler deficit or slightly lower protein.`,
    );
  }

  const heightM = input.heightCm / 100;
  const bmi = heightM > 0 ? input.weightKg / (heightM * heightM) : 0;
  const proteinPerKg = input.proteinPerKg ?? DEFAULT_PROTEIN_PER_KG;
  if (bmi >= 30 && proteinPerKg >= 1.8) {
    warnings.push(
      `Protein (${result.proteinG} g) is scaled from total bodyweight. At higher bodyweights, 1.4–1.6 g/kg (or scaling from target weight) is often more practical.`,
    );
  }

  return warnings;
}

export type CalorieBudgetState = 'under' | 'near' | 'over';

/**
 * Classify daily calorie intake with a +5% (min 50 kcal) grace band above target so going
 * a few calories over doesn't flash red given normal food-label variance.
 */
export function calorieBudgetState(consumed: number, target: number): CalorieBudgetState {
  if (consumed <= target) return 'under';
  const grace = Math.max(50, Math.round(target * 0.05));
  return consumed <= target + grace ? 'near' : 'over';
}
