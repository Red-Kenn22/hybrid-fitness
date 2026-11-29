import { perServing } from '../engines/mealPlanner';
import type { Aisle, NutrientsPer100g, Recipe, RecipeIngredient, RecipeTag } from '../types';

/**
 * Bundled starter recipes (0 Firestore reads). Nutrition is typical UK per-100 g values for
 * generic ingredients (approximate — swap in your own foods for brand accuracy).
 */

type N = [kcal: number, protein: number, carbs: number, fat: number, fibre: number];
const n = ([kcal, proteinG, carbsG, fatG, fibreG]: N): NutrientsPer100g => ({ kcal, proteinG, carbsG, fatG, fibreG });

// name → [per 100 g, aisle]
const I: Record<string, [N, Aisle]> = {
  'Porridge oats': [[375, 11, 60, 8, 9], 'dry'],
  'Semi-skimmed milk': [[50, 3.6, 4.8, 1.8, 0], 'dairy'],
  'Greek-style yoghurt 0% fat': [[57, 10.3, 3.6, 0.2, 0], 'dairy'],
  'Whey protein': [[380, 78, 7, 5.5, 0.5], 'other'],
  'Frozen mixed berries': [[40, 0.9, 6.9, 0.2, 3.5], 'frozen'],
  'Large free-range eggs': [[131, 12.6, 0.1, 9, 0], 'dairy'],
  'Wholemeal bread': [[230, 10, 39, 2.6, 7], 'bakery'],
  Butter: [[744, 0.6, 0.6, 82, 0], 'dairy'],
  Granola: [[450, 9, 62, 17, 6], 'dry'],
  Honey: [[329, 0.3, 81, 0, 0], 'tins'],
  'Chicken breast (raw)': [[106, 24, 0, 1.1, 0], 'meat'],
  'Basmati rice (dry)': [[353, 8.1, 78, 0.9, 1.8], 'dry'],
  Broccoli: [[35, 3.5, 2.6, 0.6, 2.6], 'produce'],
  'Olive oil': [[824, 0, 0, 91.6, 0], 'tins'],
  'Plain tortilla wrap': [[290, 8.5, 48, 6.5, 2.8], 'bakery'],
  'Tuna chunks in spring water (drained)': [[109, 25, 0, 1, 0], 'tins'],
  'Sweetcorn (drained)': [[79, 2.7, 13.7, 1.2, 2.6], 'tins'],
  'Light mayonnaise': [[268, 0.8, 7.8, 26, 0], 'tins'],
  'Little gem lettuce': [[15, 1, 1.7, 0.3, 1.2], 'produce'],
  '5% fat beef mince': [[124, 21, 0, 4.5, 0], 'meat'],
  'Kidney beans (drained)': [[100, 6.9, 13.5, 0.6, 6.2], 'tins'],
  'Chopped tomatoes': [[22, 1.1, 3.6, 0.1, 0.9], 'tins'],
  Onion: [[36, 1.2, 7.9, 0.2, 1.4], 'produce'],
  'Red pepper': [[26, 1, 4.6, 0.4, 1.7], 'produce'],
  'Salmon fillet': [[208, 20, 0, 13.4, 0], 'meat'],
  'Baby potatoes': [[72, 1.8, 15.6, 0.3, 1.6], 'produce'],
  'Green beans': [[25, 1.8, 3.2, 0.5, 3.1], 'produce'],
  'Turkey breast mince (2% fat)': [[106, 23, 0, 1.6, 0], 'meat'],
  'Wholewheat spaghetti (dry)': [[340, 13, 62, 2.5, 9], 'dry'],
  Carrot: [[34, 0.6, 7.9, 0.3, 2.4], 'produce'],
  Mushrooms: [[13, 1.8, 0.4, 0.5, 1.1], 'produce'],
  'Chickpeas (drained)': [[120, 7.2, 13.5, 2.6, 4.8], 'tins'],
  'Light coconut milk': [[70, 0.6, 1.6, 6.8, 0], 'tins'],
  'Baby spinach': [[25, 2.8, 1.6, 0.8, 2.1], 'produce'],
  'Curry paste': [[200, 3, 12, 15, 4], 'tins'],
  'Cottage cheese': [[85, 11, 3.5, 2.5, 0], 'dairy'],
  'Rye crispbread': [[350, 9, 66, 1.7, 16], 'dry'],
  'Cherry tomatoes': [[20, 0.9, 3.1, 0.3, 1.2], 'produce'],
  Banana: [[89, 1.1, 20.3, 0.3, 2.6], 'produce'],
  'Romaine lettuce': [[17, 1.2, 3.3, 0.3, 2.1], 'produce'],
  Parmesan: [[392, 35, 0, 28, 0], 'dairy'],
  Croutons: [[410, 11, 68, 10, 3.5], 'dry'],
  'Light Caesar dressing': [[150, 2, 8, 12, 0], 'tins'],
  'Peanut butter': [[600, 25, 13, 50, 6], 'tins'],
};

const ing = (name: string, grams: number): RecipeIngredient => {
  const [nut, aisle] = I[name]!;
  return { name, grams, per100g: n(nut), aisle };
};

function recipe(id: string, name: string, servings: number, tags: RecipeTag[], prepMin: number, ingredients: RecipeIngredient[], steps: string[]): Recipe {
  return { id: `starter-${id}`, name, servings, tags, prepMin, ingredients, steps, perServing: perServing(ingredients, servings), source: 'starter', createdAt: 0, updatedAt: 0 };
}

export const STARTER_RECIPES: readonly Recipe[] = [
  recipe('overnight-oats', 'Protein overnight oats', 1, ['breakfast', 'high-protein', 'veggie'], 5,
    [ing('Porridge oats', 50), ing('Semi-skimmed milk', 150), ing('Greek-style yoghurt 0% fat', 100), ing('Whey protein', 15), ing('Frozen mixed berries', 80)],
    ['Stir the oats, milk, yoghurt and whey together in a jar.', 'Top with the berries, cover and refrigerate overnight.']),
  recipe('eggs-toast', 'Scrambled eggs on toast', 1, ['breakfast', 'high-protein', 'veggie'], 10,
    [ing('Large free-range eggs', 174), ing('Wholemeal bread', 80), ing('Butter', 5)],
    ['Whisk the eggs with a pinch of salt.', 'Cook gently in the butter, stirring, until just set.', 'Serve on the toast.']),
  recipe('yoghurt-bowl', 'Greek yoghurt berry bowl', 1, ['breakfast', 'snack', 'high-protein', 'veggie'], 3,
    [ing('Greek-style yoghurt 0% fat', 250), ing('Frozen mixed berries', 100), ing('Granola', 30), ing('Honey', 10)],
    ['Defrost the berries (or microwave for 1 minute).', 'Spoon over the yoghurt and top with granola and honey.']),
  recipe('chicken-rice', 'Chicken, rice & broccoli', 4, ['lunch', 'dinner', 'high-protein', 'batch'], 30,
    [ing('Chicken breast (raw)', 600), ing('Basmati rice (dry)', 300), ing('Broccoli', 400), ing('Olive oil', 20)],
    ['Cook the rice.', 'Slice and season the chicken, then pan-fry in the oil for 8–10 minutes until cooked through.', 'Steam the broccoli for 4 minutes.', 'Divide between 4 tubs.']),
  recipe('tuna-wrap', 'Tuna & sweetcorn wrap', 1, ['lunch', 'high-protein'], 5,
    [ing('Plain tortilla wrap', 62), ing('Tuna chunks in spring water (drained)', 112), ing('Sweetcorn (drained)', 50), ing('Light mayonnaise', 15), ing('Little gem lettuce', 30)],
    ['Mix the tuna, sweetcorn and mayo.', 'Fill the wrap with lettuce and the tuna mix, then roll.']),
  recipe('chilli', 'Beef chilli con carne with rice', 5, ['dinner', 'high-protein', 'batch'], 45,
    [ing('5% fat beef mince', 500), ing('Kidney beans (drained)', 240), ing('Chopped tomatoes', 800), ing('Onion', 150), ing('Red pepper', 150), ing('Olive oil', 10), ing('Basmati rice (dry)', 300)],
    ['Soften the onion and pepper in the oil.', 'Brown the mince, add chilli powder, cumin and paprika to taste.', 'Add the tomatoes and beans; simmer for 25 minutes.', 'Serve with the cooked rice.']),
  recipe('salmon-potatoes', 'Salmon, new potatoes & green beans', 1, ['dinner', 'high-protein'], 25,
    [ing('Salmon fillet', 120), ing('Baby potatoes', 200), ing('Green beans', 100), ing('Olive oil', 5)],
    ['Boil the potatoes for 15 minutes.', 'Roast the salmon at 200 °C for 12–15 minutes.', 'Steam the beans and toss everything in the oil.']),
  recipe('turkey-bolognese', 'Turkey bolognese', 4, ['dinner', 'high-protein', 'batch'], 40,
    [ing('Turkey breast mince (2% fat)', 500), ing('Wholewheat spaghetti (dry)', 300), ing('Chopped tomatoes', 800), ing('Onion', 150), ing('Carrot', 100), ing('Mushrooms', 150), ing('Olive oil', 10)],
    ['Soften the onion, carrot and mushrooms in the oil.', 'Brown the mince, add the tomatoes and dried herbs; simmer for 20 minutes.', 'Serve with the cooked spaghetti.']),
  recipe('chickpea-curry', 'Chickpea & spinach curry', 4, ['dinner', 'veggie', 'batch'], 30,
    [ing('Chickpeas (drained)', 480), ing('Chopped tomatoes', 400), ing('Light coconut milk', 400), ing('Baby spinach', 150), ing('Onion', 150), ing('Curry paste', 50), ing('Basmati rice (dry)', 300)],
    ['Fry the onion, then the curry paste for a minute.', 'Add the chickpeas, tomatoes and coconut milk; simmer for 15 minutes.', 'Stir in the spinach until wilted. Serve with rice.']),
  recipe('cottage-crispbread', 'Cottage cheese crispbreads', 1, ['snack', 'high-protein', 'veggie'], 3,
    [ing('Cottage cheese', 150), ing('Rye crispbread', 20), ing('Cherry tomatoes', 80)],
    ['Spread the cottage cheese on the crispbreads and top with halved tomatoes.']),
  recipe('shake-banana', 'Protein shake & banana', 1, ['snack', 'breakfast', 'high-protein', 'veggie'], 2,
    [ing('Whey protein', 30), ing('Semi-skimmed milk', 300), ing('Banana', 120)],
    ['Shake the whey with the milk. Eat the banana alongside.']),
  recipe('chicken-caesar', 'Chicken Caesar salad', 1, ['lunch', 'high-protein'], 15,
    [ing('Chicken breast (raw)', 150), ing('Romaine lettuce', 100), ing('Parmesan', 15), ing('Croutons', 20), ing('Light Caesar dressing', 30)],
    ['Grill or pan-fry the chicken and slice.', 'Toss the lettuce with the dressing, then top with chicken, parmesan and croutons.']),
  recipe('pb-banana-toast', 'Peanut butter & banana toast', 1, ['breakfast', 'snack', 'veggie'], 5,
    [ing('Wholemeal bread', 40), ing('Peanut butter', 15), ing('Banana', 60)],
    ['Toast the bread, spread with peanut butter and top with sliced banana.']),
];

export const isStarter = (id: string) => id.startsWith('starter-');
export const getStarter = (id: string) => STARTER_RECIPES.find((r) => r.id === id);

export const TAG_LABELS: Record<RecipeTag, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snack: 'Snack',
  'high-protein': 'High protein',
  batch: 'Batch cook',
  veggie: 'Veggie',
};
