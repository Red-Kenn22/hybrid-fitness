import { addDays, diffDays, todayKey } from '../../engines/dates';
import { macrosForGrams, sumMacros } from '../../engines/macros';
import { getCycleStatus, SYMPTOM_OPTIONS } from '../../engines/cycle';
import { withBody } from '../../engines/measurements';
import { incrementFor, suggestNext } from '../../engines/overload';
import { DEFAULT_TRAINING, getExercise, getProgramme } from '../../data/training';
import { SUGGESTED_HABITS, targetsFor } from '../../lib/profileDefaults';
import { finishSession, sessionFromDay } from '../../lib/workouts';
import type { BodyMeasurements, CycleRecord, DailyLog, Recipe, RecipeIngredient, FoodItem, LiftBest, LoggedSet, MealEntry, MealSlot, UserProfile, WorkoutLog } from '../../types';
import { DEMO_UID } from './local';
import { buildDemoRuns } from './seedRuns';
import { STARTER_RECIPES } from '../../data/recipes';
import { mondayOf } from '../../engines/dates';
import { emptyPlan, fillWeek, perServing } from '../../engines/mealPlanner';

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

  // Tape measurements: slow recomposition over ~6 months (waist down, arms slightly up) + noise.
  const r1 = (n: number) => Math.round(n * 10) / 10;
  const noise = (amp: number) => (rand() - 0.5) * amp;
  const bodyAt = (daysAgo: number): BodyMeasurements => {
    const thigh = 55.8 + daysAgo * 0.01 + noise(0.5);
    const bicep = 27.6 - daysAgo * 0.002 + noise(0.3);
    return {
      waist: r1(76.3 + daysAgo * 0.028 + noise(1.2)),
      hips: r1(98.8 + daysAgo * 0.012 + noise(0.8)),
      chest: r1(90.5 + daysAgo * 0.008 + noise(0.6)),
      thighL: r1(thigh),
      thighR: r1(thigh - 0.4 + noise(0.2)),
      bicepL: r1(bicep),
      bicepR: r1(bicep + 0.2 + noise(0.2)),
    };
  };

  const dailyLogs: DailyLog[] = [];
  const DAYS = 42;
  // Older measurement-only days (fortnightly) before the detailed 6 weeks.
  for (let d = 182; d >= DAYS + 7; d -= 14) {
    const date = addDays(today, -d);
    dailyLogs.push(withBody({ date, meals: [], totals: sumMacros([]), metrics: {}, habits: {}, updatedAt: ts - d * 86_400_000 }, bodyAt(d)));
  }
  for (let i = DAYS - 1; i >= 0; i--) {
    const date = addDays(today, -i);
    const isToday = i === 0;
    const slots: MealSlot[] = isToday ? ['breakfast'] : ['breakfast', 'lunch', 'dinner', 'snacks'];
    const meals: MealEntry[] = [];
    for (const slot of slots) {
      for (const [foodKey, grams] of pick(MEAL_TEMPLATES[slot] ?? [])) {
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

    const habits: Record<string, boolean> = {};
    habitsConfig.forEach((h) => {
      habits[h.id] = isToday ? rand() > 0.6 : rand() > 0.3;
    });

    let log: DailyLog = { date, meals, totals: sumMacros(meals), metrics, habits, updatedAt: ts - i * 86_400_000 };
    if (i % 7 === 1) log = withBody(log, bodyAt(i));

    // Watch data (as if Health Connect were connected) for the last month. Deterministic so
    // the rest of the seeded data keeps the same random sequence.
    if (i < 30) {
      const sleepMin = Math.round(425 + Math.sin(i * 1.7) * 40 + Math.cos(i * 0.6) * 15);
      const end = new Date(`${date}T06:50:00`).getTime() + Math.round(Math.sin(i) * 20) * 60_000;
      log.health = {
        sleepMin,
        sleepStart: new Date(end - (sleepMin + 18) * 60_000).toISOString(),
        sleepEnd: new Date(end).toISOString(),
        restingHr: Math.round(54 + Math.sin(i * 2.3) * 2 + (i % 9 === 4 ? 4 : 0)),
        syncedAt: ts,
      };
    }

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

  // ~4 weeks of the 4-day upper/lower programme, progressed with the real double-progression engine.
  const programme = getProgramme('strength-4day');
  const workouts: WorkoutLog[] = [];
  let bests: Record<string, LiftBest> = {};
  let sessionCount = 0;
  if (programme) {
    const startKg: Record<string, number> = {
      'bench-press': 35, 'barbell-row': 37.5, 'db-shoulder-press': 12, 'lat-pulldown': 35, 'triceps-pushdown': 15,
      'db-curl': 8, 'back-squat': 55, 'romanian-deadlift': 50, 'walking-lunge': 10, 'leg-curl': 25, 'calf-raise': 40,
      'overhead-press': 25, 'incline-db-press': 14, 'seated-cable-row': 35, 'lateral-raise': 5, 'hammer-curl': 8,
      'face-pull': 15, deadlift: 75, 'front-squat': 40, 'hip-thrust': 70, 'leg-extension': 30,
    };
    const lastSets = new Map<string, LoggedSet[]>();
    const sessionDays = [-27, -26, -24, -23, -20, -19, -17, -16, -13, -12, -10, -9, -6, -5, -3, -2];
    for (const offset of sessionDays) {
      const day = programme.days[sessionCount % programme.days.length];
      if (!day) continue;
      const date = addDays(today, offset);
      const startedAt = new Date(`${date}T18:15:00`).getTime();
      const status = getCycleStatus(date, cycles, profile.cycleSettings, today);
      const session = sessionFromDay(programme, day, 'gym', {
        now: startedAt,
        cycle: status ? { phase: status.phase, day: status.cycleDay } : null,
      });
      session.id = `seed_workout_${sessionCount}`;
      session.exercises.forEach((ex, i) => {
        ex.key = `${session.id}_${i}`;
        const rx = ex.prescription;
        const def = getExercise(ex.exerciseId);
        if (!rx || !def) return;
        const prev = lastSets.get(ex.exerciseId) ?? [];
        const inc = incrementFor(def.equipment, DEFAULT_TRAINING);
        const sug = suggestNext(rx, prev, inc);
        const weight = sug.weightKg ?? startKg[ex.exerciseId];
        ex.sets = ex.sets.map((_, setIdx) => {
          const fatigue = setIdx >= 2 && rand() > 0.55 ? 1 : 0;
          const wobble = Math.round(rand() * 2) - 1;
          const reps = Math.max(rx.repMin - 1, Math.min(rx.repMax + (def.mode === 'time' ? 15 : 1), sug.targetReps + wobble - fatigue));
          const set: LoggedSet = { reps: def.mode === 'time' ? Math.round(reps / 5) * 5 : reps, done: true };
          if (weight !== undefined) set.weightKg = weight;
          if (setIdx === ex.sets.length - 1) set.rpe = 8 + (fatigue ? 1 : 0);
          return set;
        });
        lastSets.set(ex.exerciseId, ex.sets);
      });
      const finished = finishSession(session, bests, startedAt + (55 + Math.round(rand() * 15)) * 60_000);
      bests = finished.bests;
      workouts.push({ ...finished.log, updatedAt: finished.log.endedAt ?? startedAt });
      sessionCount++;
    }
    profile.activeProgrammes = [
      { programmeId: programme.id, startedOn: addDays(today, -27), nextDayIndex: sessionCount % programme.days.length, location: 'gym' },
    ];
    profile.training = { ...DEFAULT_TRAINING };
    profile.liftBests = bests;
  }

  const cardio = buildDemoRuns({ today, profile, cycles, rand });
  workouts.push(...cardio.workouts);
  profile.running = cardio.running;
  profile.yoga = { plan: { programmeId: 'yoga-4wk', startedOn: addDays(today, -22), nextIndex: cardio.yogaNext } };

  // Two of "your" recipes built from the sample foods, and this week's plan filled in.
  const ingFrom = (key: string, grams: number): RecipeIngredient => {
    const f = foodById.get(key)!;
    return { foodId: f.id, name: f.name, grams, per100g: f.per100g };
  };
  const mk = (id: string, name: string, servings: number, tags: Recipe['tags'], ingredients: RecipeIngredient[], steps: string[]): Recipe => ({
    id, name, servings, tags, ingredients, steps, perServing: perServing(ingredients, servings), source: 'custom', createdAt: ts - 20 * 86_400_000, updatedAt: ts - 20 * 86_400_000,
  });
  const recipes: Recipe[] = [
    mk('seed_recipe_mealprep', 'Sunday chicken meal prep', 4, ['lunch', 'dinner', 'high-protein', 'batch'],
      [ingFrom('chicken', 600), ingFrom('rice', 280), ingFrom('broccoli', 320)],
      ['Cook the rice.', 'Season and roast the chicken at 200 °C for 25 minutes.', 'Steam the broccoli and portion into 4 tubs.']),
    mk('seed_recipe_brekkie', 'Berry protein porridge', 1, ['breakfast', 'high-protein', 'veggie'],
      [ingFrom('oats', 50), ingFrom('milk', 200), ingFrom('whey', 25), ingFrom('berries', 80)],
      ['Microwave the oats and milk for 2 minutes, stir in the whey, top with berries.']),
  ];
  let planId = 0;
  const mealPlans = [
    fillWeek(emptyPlan(mondayOf(today), ts), {
      recipes: [...recipes, ...STARTER_RECIPES],
      targets: profile.targets,
      mode: 'empty',
      seed: 7,
      newId: () => `seed_plan_${planId++}`,
    }),
  ];

  return { profile, dailyLogs, foods, cycles, workouts, recipes, mealPlans };
}
