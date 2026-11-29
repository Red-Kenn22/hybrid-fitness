import { describe, expect, it } from 'vitest';
import {
  ageOn,
  bmrMifflinStJeor,
  calculateTargets,
  calorieBudgetState,
  kcalFromMacros,
  macrosForGrams,
  rollingAverage,
  scaleMacros,
  sumMacros,
  targetWarnings,
  tdee,
  weeklyRateOfChange,
} from './macros';

describe('bmrMifflinStJeor', () => {
  it('matches the published equation for a male', () => {
    // 10*80 + 6.25*180 - 5*30 + 5 = 800 + 1125 - 150 + 5
    expect(bmrMifflinStJeor({ sex: 'male', weightKg: 80, heightCm: 180, age: 30 })).toBe(1780);
  });

  it('matches the published equation for a female', () => {
    // 10*65 + 6.25*165 - 5*28 - 161 = 650 + 1031.25 - 140 - 161
    expect(bmrMifflinStJeor({ sex: 'female', weightKg: 65, heightCm: 165, age: 28 })).toBeCloseTo(1380.25);
  });
});

describe('tdee', () => {
  it('applies activity multipliers from 1.2 to 1.9', () => {
    expect(tdee(1000, 'sedentary')).toBe(1200);
    expect(tdee(1000, 'moderate')).toBe(1550);
    expect(tdee(1000, 'athlete')).toBe(1900);
  });
});

describe('ageOn', () => {
  it('handles birthdays not yet reached this year', () => {
    expect(ageOn('1995-12-01', new Date(2026, 10, 28))).toBe(30);
    expect(ageOn('1995-11-28', new Date(2026, 10, 28))).toBe(31);
  });
});

describe('calculateTargets', () => {
  const base = { sex: 'male' as const, weightKg: 80, heightCm: 180, age: 30, activity: 'moderate' as const };

  it('uses maintenance calories for the maintain goal', () => {
    const t = calculateTargets({ ...base, goal: 'maintain' });
    expect(t.bmr).toBe(1780);
    expect(t.tdee).toBe(2759); // 1780 * 1.55
    expect(t.kcal).toBe(2759);
  });

  it('applies goal modifiers (−20%, −15%, +10%)', () => {
    expect(calculateTargets({ ...base, goal: 'fatLossAggressive' }).kcal).toBe(Math.round(2759 * 0.8));
    expect(calculateTargets({ ...base, goal: 'fatLoss' }).kcal).toBe(Math.round(2759 * 0.85));
    expect(calculateTargets({ ...base, goal: 'leanBulk' }).kcal).toBe(Math.round(2759 * 1.1));
  });

  it('defaults protein to 1.8 g/kg and respects overrides', () => {
    expect(calculateTargets({ ...base, goal: 'maintain' }).proteinG).toBe(144);
    expect(calculateTargets({ ...base, goal: 'maintain', proteinPerKg: 2 }).proteinG).toBe(160);
  });

  it('never drops fat below 0.7 g/kg', () => {
    // Very low calorie target where 25% of kcal would be under the floor.
    const t = calculateTargets({
      sex: 'female',
      weightKg: 90,
      heightCm: 150,
      age: 60,
      activity: 'sedentary',
      goal: 'fatLossAggressive',
    });
    expect(t.fatG).toBeGreaterThanOrEqual(Math.round(90 * 0.7));
  });

  it('gives carbs the remaining calories and macros add up to ~kcal', () => {
    const t = calculateTargets({ ...base, goal: 'maintain' });
    const fromMacros = t.proteinG * 4 + t.carbsG * 4 + t.fatG * 9;
    expect(Math.abs(fromMacros - t.kcal)).toBeLessThanOrEqual(6);
  });

  it('never returns negative carbs', () => {
    const t = calculateTargets({ ...base, weightKg: 140, goal: 'fatLossAggressive', activity: 'sedentary', proteinPerKg: 2.4 });
    expect(t.carbsG).toBeGreaterThanOrEqual(0);
  });
});

describe('macro helpers', () => {
  const oats = { kcal: 375, proteinG: 11, carbsG: 60, fatG: 8, fibreG: 9 };

  it('scales per-100g values to grams', () => {
    expect(macrosForGrams(oats, 40)).toEqual({ kcal: 150, proteinG: 4.4, carbsG: 24, fatG: 3.2, fibreG: 3.6 });
  });

  it('sums entries and rounds', () => {
    const a = macrosForGrams(oats, 40);
    expect(sumMacros([a, a])).toEqual({ kcal: 300, proteinG: 8.8, carbsG: 48, fatG: 6.4, fibreG: 7.2 });
    expect(sumMacros([])).toEqual({ kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, fibreG: 0 });
  });

  it('scales snapshotted entries proportionally', () => {
    expect(scaleMacros({ kcal: 100, proteinG: 10, carbsG: 5, fatG: 2, fibreG: 1 }, 1.5)).toEqual({
      kcal: 150, proteinG: 15, carbsG: 7.5, fatG: 3, fibreG: 1.5,
    });
  });

  it('computes Atwater kcal', () => {
    expect(kcalFromMacros({ proteinG: 30, carbsG: 50, fatG: 10 })).toBe(410);
  });
});

describe('rollingAverage', () => {
  it('averages the trailing 7 calendar days', () => {
    const pts = [
      { date: '2026-11-01', value: 80 },
      { date: '2026-11-02', value: 81 },
      { date: '2026-11-03', value: 82 },
    ];
    const r = rollingAverage(pts);
    expect(r.map((p) => p.avg)).toEqual([80, 80.5, 81]);
  });

  it('skips missing days rather than treating them as zero', () => {
    const r = rollingAverage([
      { date: '2026-11-01', value: 80 },
      { date: '2026-11-05', value: 82 },
    ]);
    expect(r[1]?.avg).toBe(81);
  });

  it('drops readings that fall outside the window', () => {
    const r = rollingAverage([
      { date: '2026-11-01', value: 90 },
      { date: '2026-11-08', value: 80 }, // 11-01 is 7 days earlier → outside a 7-day window
    ]);
    expect(r[1]?.avg).toBe(80);
  });

  it('sorts unsorted input', () => {
    const r = rollingAverage([
      { date: '2026-11-03', value: 82 },
      { date: '2026-11-01', value: 80 },
    ]);
    expect(r[0]?.date).toBe('2026-11-01');
  });

  it('computes a weekly rate of change', () => {
    const r = rollingAverage([
      { date: '2026-11-01', value: 80 },
      { date: '2026-11-15', value: 79 },
    ]);
    // trend: 80 → 79 over 14 days = −0.5 kg/week
    expect(weeklyRateOfChange(r)).toBe(-0.5);
  });
});

describe('targetWarnings and calorieBudgetState', () => {
  it('flags adolescent deficits, below-BMR targets, low carbs and high-BMI protein', () => {
    const teenInput = { sex: 'female' as const, weightKg: 52, heightCm: 160, age: 16, activity: 'sedentary' as const, goal: 'fatLossAggressive' as const };
    const teenRes = calculateTargets(teenInput);
    const teenW = targetWarnings(teenInput, teenRes);
    expect(teenW.some((w) => w.includes('adults (18+)'))).toBe(true);
    expect(teenW.some((w) => w.includes('BMR'))).toBe(true);

    const lowCarbInput = {
      sex: 'female' as const,
      weightKg: 75,
      heightCm: 165,
      age: 30,
      activity: 'light' as const,
      goal: 'fatLossAggressive' as const,
      proteinPerKg: 2.2,
    };
    const lowCarbRes = calculateTargets(lowCarbInput);
    expect(targetWarnings(lowCarbInput, lowCarbRes).some((w) => w.includes('2 g/kg'))).toBe(true);

    const highBmiInput = { sex: 'male' as const, weightKg: 115, heightCm: 175, age: 35, activity: 'moderate' as const, goal: 'fatLoss' as const, proteinPerKg: 1.8 };
    const highBmiRes = calculateTargets(highBmiInput);
    expect(targetWarnings(highBmiInput, highBmiRes).some((w) => w.includes('higher bodyweights'))).toBe(true);
  });

  it('gives a +5% (min 50 kcal) grace band above target before flagging over', () => {
    expect(calorieBudgetState(1800, 2000)).toBe('under');
    expect(calorieBudgetState(2000, 2000)).toBe('under');
    expect(calorieBudgetState(2080, 2000)).toBe('near'); // +4%
    expect(calorieBudgetState(2150, 2000)).toBe('over'); // +7.5%
  });
});
