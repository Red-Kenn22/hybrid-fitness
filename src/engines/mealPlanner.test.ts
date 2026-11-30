import { describe, expect, it } from 'vitest';
import { getStarter, STARTER_RECIPES } from '../data/recipes';
import type { FoodItem, MealPlan } from '../types';
import { isoWeekId, mondayOf } from './dates';
import {
  dayTotals,
  emptyPlan,
  fillWeek,
  formatQty,
  gapSuggestions,
  guessAisle,
  itemMacros,
  perServing,
  recipeItem,
  roundServings,
  shoppingList,
  shoppingText,
  slotShares,
  slotTag,
  weekDates,
} from './mealPlanner';

let n = 0;
const newId = () => `id${n++}`;
const targets = { kcal: 2000, proteinG: 140 };

describe('weeks', () => {
  it('finds Mondays and ISO week ids', () => {
    expect(mondayOf('2026-11-29')).toBe('2026-11-23');
    expect(isoWeekId('2026-11-30')).toBe('2026-W49');
    expect(isoWeekId('2027-01-01')).toBe('2026-W53'); // Friday 1 Jan belongs to the last week of 2026
    expect(isoWeekId('2026-01-01')).toBe('2026-W01');
    expect(weekDates('2026-11-30')).toHaveLength(7);
  });
});

describe('recipe maths', () => {
  it('divides totals by servings', () => {
    const ings = [{ name: 'Chicken', grams: 400, per100g: { kcal: 100, proteinG: 25, carbsG: 0, fatG: 1, fibreG: 0 } }];
    expect(perServing(ings, 2)).toEqual({ kcal: 200, proteinG: 50, carbsG: 0, fatG: 2, fibreG: 0 });
  });
  it('rounds portions to halves between ½ and 3', () => {
    expect(roundServings(1.3)).toBe(1.5);
    expect(roundServings(0.1)).toBe(0.5);
    expect(roundServings(9)).toBe(3);
  });
  it('starter recipes have sensible per-serving numbers', () => {
    for (const r of STARTER_RECIPES) {
      expect(r.perServing.kcal).toBeGreaterThan(100);
      expect(r.perServing.kcal).toBeLessThan(900);
      expect(r.tags.length).toBeGreaterThan(0);
    }
    expect(getStarter('starter-chicken-rice')!.perServing.proteinG).toBeGreaterThan(35);
  });
});

describe('fillWeek', () => {
  const plan = emptyPlan('2026-11-30');
  const filled = fillWeek(plan, { recipes: STARTER_RECIPES, targets, mode: 'empty', newId, seed: 1 });

  it('fills every slot and lands each day near the calorie target', () => {
    for (const d of weekDates('2026-11-30')) {
      const day = filled.days[d]!;
      expect(day.breakfast.length + day.lunch.length + day.dinner.length + day.snacks.length).toBe(4);
      const t = dayTotals(day);
      expect(t.kcal).toBeGreaterThan(1600);
      expect(t.kcal).toBeLessThan(2400);
    }
  });

  it('reuses a batch-cook dinner as the next lunch', () => {
    const dates = weekDates('2026-11-30');
    const pairs = dates.slice(1).map((d, i) => ({ prev: filled.days[dates[i]!]!.dinner[0], lunch: filled.days[d]!.lunch[0] }));
    const leftovers = pairs.filter((p) => p.lunch?.kind === 'recipe' && p.lunch.leftover);
    expect(leftovers.length).toBeGreaterThan(0);
    for (const p of leftovers) expect(p.lunch?.kind === 'recipe' && p.prev?.kind === 'recipe' && p.lunch.recipeId === p.prev.recipeId).toBe(true);
  });

  it('is repeatable for a seed and keeps locked items when replacing', () => {
    const again = fillWeek(plan, { recipes: STARTER_RECIPES, targets, mode: 'empty', newId, seed: 1 });
    const names = (p: MealPlan) => Object.values(p.days).flatMap((d) => d.dinner.map((i) => i.name));
    expect(names(again)).toEqual(names(filled));

    const first = weekDates('2026-11-30')[0]!;
    const locked: MealPlan = {
      ...filled,
      days: { ...filled.days, [first]: { ...filled.days[first]!, dinner: [{ ...filled.days[first]!.dinner[0]!, locked: true }] } },
    };
    const replaced = fillWeek(locked, { recipes: STARTER_RECIPES, targets, mode: 'replace', newId, seed: 99 });
    expect(replaced.days[first]!.dinner[0]!.name).toBe(filled.days[first]!.dinner[0]!.name);
  });
});

describe('gapSuggestions', () => {
  const yoghurt: FoodItem = {
    id: 'y', name: 'Greek yoghurt', source: 'custom', per100g: { kcal: 57, proteinG: 10.3, carbsG: 3.6, fatG: 0.2, fibreG: 0 }, useCount: 5, lastUsedAt: 0, createdAt: 0,
  };
  const crisps: FoodItem = { ...yoghurt, id: 'c', name: 'Crisps', per100g: { kcal: 530, proteinG: 6, carbsG: 50, fatG: 33, fibreG: 4 }, useCount: 0 };

  it('prefers high-protein options when protein is short', () => {
    const foodsOnly = gapSuggestions({ kcal: 300, proteinG: 25 }, [crisps, yoghurt], []);
    expect(foodsOnly[0]?.name).toBe('Greek yoghurt');
    expect(foodsOnly[0]?.grams).toBe(240);
    const withRecipes = gapSuggestions({ kcal: 300, proteinG: 25 }, [crisps, yoghurt], STARTER_RECIPES);
    expect(withRecipes.every((o) => o.macros.kcal <= 330)).toBe(true);
    expect(withRecipes[0]!.macros.proteinG).toBeGreaterThanOrEqual(24);
    expect(withRecipes.some((o) => o.kind === 'recipe')).toBe(true);
  });
  it('skips raw/dry ingredients, enforces post-snap calorie cap, and uses pack servings', () => {
    const chicken: FoodItem = { ...yoghurt, id: 'ch', name: 'Chicken breast (raw)', per100g: { kcal: 106, proteinG: 24, carbsG: 0, fatG: 1.1, fibreG: 0 } };
    const mince: FoodItem = { ...yoghurt, id: 'm', name: '5% fat beef mince', per100g: { kcal: 124, proteinG: 21, carbsG: 0, fatG: 4.5, fibreG: 0 } };
    const salmon: FoodItem = { ...yoghurt, id: 'sa', name: 'Salmon fillet', per100g: { kcal: 208, proteinG: 20, carbsG: 0, fatG: 13, fibreG: 0 } };
    const bread: FoodItem = { ...yoghurt, id: 'b', name: 'Wholemeal bread', servingSizeG: 40, per100g: { kcal: 230, proteinG: 10, carbsG: 39, fatG: 2.6, fibreG: 7 } };
    const bigPack: FoodItem = { ...yoghurt, id: 'bp', name: 'Protein flapjack', servingSizeG: 200, per100g: { kcal: 400, proteinG: 20, carbsG: 45, fatG: 15, fibreG: 5 } };
    const s = gapSuggestions({ kcal: 300, proteinG: 0 }, [chicken, mince, salmon, bread], []);
    expect(s.map((o) => o.name)).toEqual(['Wholemeal bread']);
    expect(s[0]!.grams).toBe(120); // 3 slices, not 130 g
    // 0.5x of 200 g = 400 kcal, way over a 100 kcal gap — must be rejected
    expect(gapSuggestions({ kcal: 100, proteinG: 10 }, [bigPack], [])).toEqual([]);
  });
  it('suggests nothing when the day is basically done', () => {
    expect(gapSuggestions({ kcal: 50, proteinG: 2 }, [yoghurt], STARTER_RECIPES)).toEqual([]);
  });
});

describe('shopping list', () => {
  it('guesses UK aisles without substring false positives', () => {
    expect(guessAisle('Frozen mixed berries')).toBe('frozen');
    expect(guessAisle('Tuna chunks in spring water')).toBe('tins');
    expect(guessAisle('Chickpeas (drained)')).toBe('tins');
    expect(guessAisle('Olive oil')).toBe('tins');
    expect(guessAisle('Green beans')).toBe('produce');
    expect(guessAisle('Boiled potatoes')).toBe('produce');
    expect(guessAisle('Clementine')).toBe('produce');
    expect(guessAisle('Butternut squash')).toBe('produce');
    expect(guessAisle('Boiled eggs')).toBe('dairy');
    expect(guessAisle('Rolled oats')).toBe('dry');
    expect(guessAisle('Rotini')).toBe('dry');
    expect(guessAisle('Sweet potato')).toBe('produce');
    expect(guessAisle('Chicken thighs')).toBe('meat');
    expect(guessAisle('Sourdough bread')).toBe('bakery');
    expect(guessAisle('Veggie burger')).toBe('other');
    expect(guessAisle('Mystery item')).toBe('other');
  });

  it('scales by portions, merges starter + custom foods by name and groups by aisle', () => {
    const plan = emptyPlan('2026-11-30');
    const d0 = weekDates('2026-11-30')[0]!;
    const d1 = weekDates('2026-11-30')[1]!;
    const cr = getStarter('starter-chicken-rice')!; // 4 servings, 600 g chicken
    const caesar = getStarter('starter-chicken-caesar')!; // 150 g chicken
    plan.days[d0]!.dinner = [recipeItem(cr, 2, 'a')];
    plan.days[d1]!.lunch = [recipeItem(caesar, 1, 'b'), { id: 'c', kind: 'recipe', recipeId: 'gone', name: 'Deleted recipe', servings: 1, perServing: cr.perServing }];
    plan.days[d1]!.snacks = [
      { id: 'd', kind: 'food', foodId: 'f1', name: 'Apples', grams: 300, per100g: { kcal: 52, proteinG: 0.3, carbsG: 12, fatG: 0.2, fibreG: 2.4 } },
      { id: 'e', kind: 'food', foodId: 'custom-chick', name: 'Chicken breast (raw)', grams: 100, per100g: { kcal: 106, proteinG: 24, carbsG: 0, fatG: 1.1, fibreG: 0 } },
    ];
    const { items, missing } = shoppingList(plan, (id) => getStarter(id), { apples: 'snacks' });
    const chicken = items.find((i) => i.name === 'Chicken breast (raw)')!;
    expect(chicken.grams).toBe(550);
    expect(chicken.usedIn).toEqual(['Chicken, rice & broccoli', 'Chicken Caesar salad', 'Chicken breast (raw)']);
    expect(items.find((i) => i.name === 'Apples')?.aisle).toBe('snacks');
    expect(missing).toEqual(['Deleted recipe']);
    expect(items[0]!.aisle).toBe('produce'); // aisle order
    expect(itemMacros(plan.days[d0]!.dinner[0]!).kcal).toBe(cr.perServing.kcal * 2);

    const text = shoppingText('Shopping', items, [{ name: 'Bin bags', checked: false }], { [chicken.key]: true });
    expect(text).toContain('Dairy & eggs');
    expect(text).not.toContain('Chicken breast');
    expect(text).not.toContain('Meat & fish'); // its only item is ticked
    expect(text).toContain('- Bin bags');
  });

  it('formats quantities rounded up like a shopping list', () => {
    expect(formatQty(3)).toBe('5 g');
    expect(formatQty(47)).toBe('50 g');
    expect(formatQty(454)).toBe('460 g');
    expect(formatQty(996)).toBe('1 kg');
    expect(formatQty(1240)).toBe('1.3 kg');
    expect(formatQty(2000)).toBe('2 kg');
  });
});

describe('custom meal sections', () => {
  it('splits calories across extra snack sections', () => {
    const shares = slotShares(['breakfast', 'snack-am', 'lunch', 'snack-pm', 'dinner', 'snacks']);
    expect(Object.values(shares).reduce((a, b) => a + b, 0)).toBeCloseTo(1);
    expect(shares['snack-am']).toBeCloseTo(0.2 / 3);
    expect(shares.dinner).toBeCloseTo((0.35 / 0.9) * 0.8);
    expect(slotShares(['breakfast', 'lunch', 'dinner']).lunch).toBeCloseTo(0.3 / 0.9);
    expect(slotTag('snack-am')).toBe('snack');
    expect(slotTag('dinner')).toBe('dinner');
  });

  it('fills every configured section and keeps items in removed sections', () => {
    const slots = ['breakfast', 'snack-am', 'lunch', 'snack-pm', 'dinner'];
    const plan = emptyPlan('2026-11-30');
    const d0 = weekDates('2026-11-30')[0]!;
    plan.days[d0] = { snacks: [recipeItem(getStarter('starter-shake-banana')!, 1, 'old')] };
    const filled = fillWeek(plan, { recipes: STARTER_RECIPES, targets, mode: 'empty', slots, newId, seed: 3 });
    for (const s of slots) expect(filled.days[d0]![s]?.length).toBe(1);
    expect(filled.days[d0]!.snacks?.[0]?.id).toBe('old');
  });
});
