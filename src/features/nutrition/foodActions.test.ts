import { describe, expect, it } from 'vitest';
import type { MealEntry } from '../../types';
import { copyEntriesTo, entriesFromSavedMeal, savedMealFrom } from './foodActions';

const entry = (id: string, kcal: number, slot = 'breakfast'): MealEntry => ({
  id, slot, source: 'food', name: `Food ${id}`, grams: 100, loggedAt: 1, kcal, proteinG: 10, carbsG: 5, fatG: 2, fibreG: 1,
});

describe('saved meals and copying', () => {
  it('snapshots entries without ids/slots and totals them', () => {
    const meal = savedMealFrom('  My breakfast ', [entry('a', 300), entry('b', 150)], 5);
    expect(meal.name).toBe('My breakfast');
    expect(meal.items).toHaveLength(2);
    expect(meal.items[0]).not.toHaveProperty('id');
    expect(meal.items[0]).not.toHaveProperty('slot');
    expect(meal.totals.kcal).toBe(450);
  });
  it('re-creates entries in a chosen section with fresh ids', () => {
    const meal = savedMealFrom('x', [entry('a', 300)]);
    const [e] = entriesFromSavedMeal(meal, 'snack-am', 9);
    expect(e).toMatchObject({ slot: 'snack-am', loggedAt: 9, kcal: 300, grams: 100 });
    expect(e!.id).not.toBe('a');
  });
  it('copies entries keeping or replacing their section', () => {
    const src = [entry('a', 300, 'breakfast'), entry('b', 100, 'snacks')];
    expect(copyEntriesTo(src).map((e) => e.slot)).toEqual(['breakfast', 'snacks']);
    expect(copyEntriesTo(src, 'lunch').map((e) => e.slot)).toEqual(['lunch', 'lunch']);
    expect(copyEntriesTo(src).every((e, i) => e.id !== src[i]!.id)).toBe(true);
  });
});
