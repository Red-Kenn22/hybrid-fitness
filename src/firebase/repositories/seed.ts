import { addDays, diffDays, todayKey } from '../../engines/dates';
import { macrosForGrams, sumMacros } from '../../engines/macros';
import { SYMPTOM_OPTIONS } from '../../engines/cycle';
import { SUGGESTED_HABITS, targetsFor } from '../../lib/profileDefaults';
import type { CycleRecord, DailyLog, FoodItem, MealEntry, MealSlot, UserProfile } from '../../types';
import { DEMO_UID } from './local';

/** Small deterministic PRNG so demo data looks the same on every reset. */
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type SeedFood = [id: string, name: string, kcal: number, p: number, c: number, f: number, fibre: number, servingG?: number, label?: string];

// Typical UK per-100g values for generic foods (approximate, for demo purposes).
const SEED_FOODS: SeedFood[] = [
  ['oats', 'Porridge oats', 375, 11, 60, 8, 9, 40, '40 g'],
  ['milk', 'Semi-skimmed milk', 50, 3.6, 4.8, 1.8, 0, 200, '200 ml'],
  ['yoghurt', 'Greek-style yoghurt 0% fat', 57, 10.3, 3.6, 0.2, 0, 150, '150 g pot'],
  ['banana', 'Banana', 89, 1.1, 20.3, 0.3, 2.6, 120, '1 medium'],
  ['berries', 'Frozen mixed berries', 40, 0.9, 6.9, 0.2, 3.5, 80, '1 portion'],
  ['bread', 'Wholemeal bread', 230, 10, 39, 2.6, 7, 40, '1 slice'],
  ['eggs', 'Large free-range eggs', 131, 12.6, 0.1, 9, 0, 58, '1 egg'],
  ['chicken', 'Chicken breast (raw)', 106, 24, 0, 1.1, 0, 150, '1 fillet'],
  ['rice', 'Basmati rice (dry)', 353, 8.1, 78, 0.9, 1.8, 75, '75 g'],
  ['broccoli', 'Tenderstem broccoli', 35, 3.5, 2.6, 0.6, 2.6, 80, '1 portion'],
  ['salmon', 'Salmon fillet', 208, 20, 0, 13.4, 0, 120, '1 fillet'],
  ['potato', 'Baby potatoes', 72, 1.8, 15.6, 0.3, 1.6, 175, '1 portion'],
  ['whey', 'Whey protein (vanilla)', 380, 78, 7, 5.5, 0.5, 30, '1 scoop'],
  ['pb', 'Smooth peanut butter', 600, 25, 13, 50, 6, 15, '1 tbsp'],
  ['cheddar', 'Mature cheddar', 416, 25, 0.1, 34.9, 0, 30, '30 g'],
  ['wrap', 'Plain tortilla wrap', 290, 8.5, 48, 6.5, 2.8, 62, '1 wrap'],
  ['tuna', 'Tuna chunks in spring water', 109, 25, 0, 1, 0, 112, '1 tin, drained'],
  ['apple', 'Apple', 52, 0.3, 11.8, 0.2, 2.4, 150, '1 medium'],
];

const MEAL_TEMPLATES: Record<MealSlot, [foodId: string, grams: number][][]> = {
  breakfast: [
    [['oats', 50], ['milk', 200], ['berries', 80], ['whey', 30]],
    [['yoghurt', 200], ['berries', 100], ['oats', 30]],
    [['bread', 80], ['eggs', 116]],
  ],
  lunch: [
    [['wrap', 62], ['tuna', 112], ['cheddar', 20]],
    [['chicken', 150], ['rice', 60], ['broccoli', 80]],
    [['bread', 80], ['chicken', 100], ['apple', 150]],
  ],
  dinner: [
    [['salmon', 120], ['potato', 200], ['broccoli', 100]],
    [['chicken', 180], ['rice', 75], ['broccoli', 80]],
    [['eggs', 174], ['bread', 40], ['cheddar', 30]],
  ],
  snacks: [
    [['banana', 120], ['pb', 15]],
    [['yoghurt', 150]],
    [['apple', 150], ['whey', 30]],
  ],
};

export function buildDemoData(now: Date = new Date()) {
  const rand = mulberry32(20261128);
  const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(rand() * arr.length)] as T;
  const today = todayKey(now);
  const ts = now.getTime();

  const foods: FoodItem[] = SEED_FOODS.map(([id, name, kcal, proteinG, carbsG, fatG, fibreG, servingSizeG, servingLabel]) => {
    const food: FoodItem = {
      id: `custom_seed_${id}`,
      name,
      source: 'custom',
      per100g: { kcal, proteinG, carbsG, fatG, fibreG },
      useCount: 0,
      lastUsedAt: 0,
      createdAt: ts - 30 * 86_400_000,
    };
    if (servingSizeG) food.servingSizeG = servingSizeG;
    if (servingLabel) food.servingLabel = servingLabel;
    return food;
  });
  const foodById = new Map(foods.map((f) => [f.id.replace('custom_seed_', ''), f]));

  const biometrics = {
    sex: 'female' as const,
    birthDate: '1994-05-14',
    heightCm: 168,
    weightKg: 68.4,
    activity: 'moderate' as const,
    goal: 'fatLoss' as const,
    proteinPerKg: 1.8,
  };
  const habitsConfig = [SUGGESTED_HABITS[0], SUGGESTED_HABITS[2], SUGGESTED_HABITS[3], SUGGESTED_HABITS[4]].filter(
    (h): h is NonNullable<typeof h> => h !== undefined,
  );
  const profile: UserProfile = {
    uid: DEMO_UID,
    displayName: 'Demo athlete',
    onboarded: true,
    biometrics,
    targets: targetsFor(biometrics, now),
    targetsOverridden: false,
    habitsConfig,
    cycleSettings: { enabled: true, defaultCycleLength: 28, defaultPeriodLength: 5 },
    activeProgrammes: [],
    createdAt: ts - 30 * 86_400_000,
    updatedAt: ts,
  };

  // Cycles: three completed (29, 27, 28 days) and the current one on day 18 today.
  const currentStart = addDays(today, -17);
  const starts = [addDays(currentStart, -84), addDays(currentStart, -55), addDays(currentStart, -28), currentStart];
  const cycles: CycleRecord[] = starts.map((startDate, i) => ({
    id: `seed_cycle_${i}`,
    startDate,
    endDate: addDays(startDate, i % 2 ? 4 : 5),
  }));

  const dailyLogs: DailyLog[] = [];
  const DAYS = 42;
  for (let i = DAYS - 1; i >= 0; i--) {
    const date = addDays(today, -i);
    const isToday = i === 0;
    const slots: MealSlot[] = isToday ? ['breakfast'] : ['breakfast', 'lunch', 'dinner', 'snacks'];
    const meals: MealEntry[] = [];
    for (const slot of slots) {
      for (const [foodKey, grams] of pick(MEAL_TEMPLATES[slot])) {
        const food = foodById.get(foodKey);
        if (!food) continue;
        food.useCount += 1;
        food.lastUsedAt = Math.max(food.lastUsedAt, ts - i * 86_400_000);
        meals.push({
          id: `seed_${date}_${slot}_${foodKey}`,
          slot,
          source: 'food',
          foodId: food.id,
          name: food.name,
          grams,
          loggedAt: ts - i * 86_400_000,
          ...macrosForGrams(food.per100g, grams),
        });
      }
    }

    // Weight trend: ~−0.3 kg/week with daily water noise; skip some mornings.
    const trend = 69.8 - ((DAYS - 1 - i) * 0.3) / 7;
    const metrics: DailyLog['metrics'] = {};
    if (rand() > 0.15 || isToday) metrics.weightKg = Math.round((trend + (rand() - 0.5) * 0.9) * 10) / 10;
    if (!isToday) {
      metrics.steps = Math.round(5500 + rand() * 7000);
      metrics.waterMl = Math.round((1500 + rand() * 1500) / 250) * 250;
    } else {
      metrics.waterMl = 750;
      metrics.steps = 3120;
    }
    if (i % 7 === 0) {
      metrics.waistCm = Math.round((76.5 - (DAYS - i) * 0.04 + (rand() - 0.5) * 0.4) * 10) / 10;
      metrics.hipCm = Math.round((99.5 - (DAYS - i) * 0.02 + (rand() - 0.5) * 0.4) * 10) / 10;
    }

    const habits: Record<string, boolean> = {};
    habitsConfig.forEach((h) => {
      habits[h.id] = isToday ? rand() > 0.6 : rand() > 0.3;
    });

    const log: DailyLog = { date, meals, totals: sumMacros(meals), metrics, habits, updatedAt: ts - i * 86_400_000 };

    // Cycle check-ins on period days of logged cycles.
    const cycle = cycles.find((c) => date >= c.startDate && c.endDate !== undefined && date <= c.endDate);
    if (cycle) {
      const dayIdx = diffDays(cycle.startDate, date);
      const flows = ['medium', 'heavy', 'medium', 'light', 'spotting', 'spotting'] as const;
      log.cycle = {
        flow: flows[dayIdx] ?? 'spotting',
        symptoms: dayIdx < 2 ? [pick(SYMPTOM_OPTIONS), 'Fatigue'] : rand() > 0.5 ? [pick(SYMPTOM_OPTIONS)] : [],
        energy: dayIdx < 2 ? 2 : 3,
      };
    }
    dailyLogs.push(log);
  }

  return { profile, dailyLogs, foods, cycles };
}
