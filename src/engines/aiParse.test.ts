import { describe, expect, it } from 'vitest';
import type { FoodItem } from '../types';
import { extractJson, matchFood, parseLabel, parsePlate, parseRecipeImport, pickModel, toPer100g } from './aiParse';

describe('extractJson', () => {
  it('finds JSON inside fences or prose', () => {
    expect(extractJson('Here you go:\n```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(extractJson('Sure! {"a": "x}y", "b": [1,2]} hope that helps')).toEqual({ a: 'x}y', b: [1, 2] });
    expect(extractJson('[{"name":"egg"}]')).toEqual([{ name: 'egg' }]);
  });
  it('errors helpfully', () => {
    expect(() => extractJson('no data here')).toThrow(/didn’t contain/);
    expect(() => extractJson('{"a": [1, 2')).toThrow(/cut off/);
  });
});

describe('nutrition parsing', () => {
  it('normalises numbers, strings and kJ', () => {
    expect(toPer100g({ kj: 1000, protein: '10,5', carbs: 20, fat: 3, fiber: 2 })).toEqual({ kcal: 239, proteinG: 10.5, carbsG: 20, fatG: 3, fibreG: 2 });
    expect(toPer100g({ protein: 5 })).toBeNull();
    expect(toPer100g({ kcal: 4000 })).toBeNull();
  });
  it('reads a label', () => {
    const l = parseLabel({ name: 'Oat bar', brand: 'Brand', per100g: { kcal: 420, protein: 8, carbs: 60, fat: 15, fibre: 6 }, servingSizeG: '35' });
    expect(l).toMatchObject({ name: 'Oat bar', servingSizeG: 35, per100g: { kcal: 420 } });
    expect(() => parseLabel({ name: 'x' })).toThrow(/per-100 g/);
  });
  it('reads plate items and drops junk', () => {
    const items = parsePlate({
      items: [
        { name: 'Chicken breast, grilled', grams: 140, per100g: { kcal: 165, protein: 31, carbs: 0, fat: 3.6 }, confidence: 'high' },
        { name: '', grams: 50, per100g: { kcal: 100 } },
        { name: 'Rice', grams: '180', per100g: { kcal: 130, protein: 2.7, carbs: 28, fat: 0.3 } },
      ],
    });
    expect(items.map((i) => [i.name, i.grams, i.confidence])).toEqual([
      ['Chicken breast, grilled', 140, 'high'],
      ['Rice', 180, 'medium'],
    ]);
    expect(() => parsePlate({ items: [] })).toThrow(/No foods/);
  });
  it('reads an imported recipe', () => {
    const r = parseRecipeImport({ name: 'Chilli', servings: '4', ingredients: [{ name: 'Beef mince', grams: 500, per100g: { kcal: 124, protein: 21, carbs: 0, fat: 4.5 } }], steps: ['Brown the mince', ''] });
    expect(r).toMatchObject({ name: 'Chilli', servings: 4, steps: ['Brown the mince'] });
    expect(() => parseRecipeImport({ error: 'Page needs a login' })).toThrow('Page needs a login');
    expect(() => parseRecipeImport({ name: 'x', ingredients: [] })).toThrow(/Couldn’t find/);
  });
});

describe('matching and models', () => {
  const food = (id: string, name: string, useCount = 0): FoodItem => ({ id, name, source: 'custom', per100g: { kcal: 1, proteinG: 0, carbsG: 0, fatG: 0, fibreG: 0 }, useCount, lastUsedAt: 0, createdAt: 0 });
  it('matches recognised foods to saved foods by high core-word overlap without false positives', () => {
    const foods = [
      food('a', 'Chicken breast (raw)'),
      food('b', 'Basmati rice (dry)'),
      food('c', 'Large free-range eggs', 3),
      food('d', 'Red pepper'),
      food('e', 'Olives'),
      food('f', 'Potato crisps'),
      food('g', 'Porridge oats'),
      food('h', 'Egg noodles'),
      food('i', 'Greek-style yoghurt 0% fat'),
    ];
    expect(matchFood('grilled chicken breast', foods)?.id).toBe('a');
    expect(matchFood('Eggs', foods)?.id).toBe('c');
    expect(matchFood('chocolate cake', foods)).toBeUndefined();
    // False-positive rejections:
    expect(matchFood('red onion', foods)).toBeUndefined();
    expect(matchFood('chicken stock', foods)).toBeUndefined();
    expect(matchFood('olive oil', foods)).toBeUndefined();
    expect(matchFood('sweet potato', foods)).toBeUndefined();
    expect(matchFood('Greek yoghurt 5%', foods)).toBeUndefined();
    expect(matchFood('Greek yoghurt 0%', foods)?.id).toBe('i');
    // Plate photos are cooked food: never match raw/dry entries or dry staples like oats.
    expect(matchFood('Basmati rice, boiled', foods, { asServed: true })).toBeUndefined();
    expect(matchFood('Chicken breast, grilled', foods, { asServed: true })).toBeUndefined();
    expect(matchFood('Porridge oats', foods, { asServed: true })).toBeUndefined();
    expect(matchFood('Eggs', foods, { asServed: true })?.id).toBe('c');
    // Recipe ingredients are as bought, so raw/dry matches are right there.
    expect(matchFood('basmati rice', foods)?.id).toBe('b');
    expect(matchFood('Porridge oats', foods)?.id).toBe('g');
  });
  it('picks the newest stable flash model', () => {
    expect(pickModel(['models/gemini-2.0-flash', 'models/gemini-2.5-flash', 'models/gemini-2.5-flash-lite', 'models/gemini-3-flash-preview'])).toBe('gemini-2.5-flash');
    expect(pickModel(['models/gemini-3-flash-preview', 'models/gemini-3-pro-preview'])).toBe('gemini-3-flash-preview');
    expect(pickModel([])).toBeUndefined();
  });
});
