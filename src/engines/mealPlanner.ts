import type { Aisle, FoodItem, Macros, MealPlan, MealSlot, PlanDay, PlanItem, Recipe, RecipeIngredient, RecipeTag } from '../types';
import { MEAL_SLOTS } from '../types';
import { addDays, isoWeekId } from './dates';
import { macrosForGrams, scaleMacros, sumMacros, ZERO_MACROS } from './macros';

/* ───────────────────────── Recipe maths ───────────────────────── */

export function recipeTotals(ingredients: readonly RecipeIngredient[]): Macros {
  return sumMacros(ingredients.map((i) => macrosForGrams(i.per100g, i.grams)));
}

export function perServing(ingredients: readonly RecipeIngredient[], servings: number): Macros {
  return scaleMacros(recipeTotals(ingredients), 1 / Math.max(servings, 0.5));
}

export function itemMacros(item: PlanItem): Macros {
  return item.kind === 'recipe' ? scaleMacros(item.perServing, item.servings) : macrosForGrams(item.per100g, item.grams);
}

export function dayTotals(day: PlanDay | undefined): Macros {
  if (!day) return { ...ZERO_MACROS };
  return sumMacros(Object.values(day).flatMap((items) => (items ?? []).map(itemMacros)));
}

/** Items in one section of a day (missing section = nothing planned). */
export const slotItems = (day: PlanDay | undefined, slot: MealSlot): PlanItem[] => day?.[slot] ?? [];

/** Portions in half steps, ½ to 3. */
export const roundServings = (x: number) => Math.min(3, Math.max(0.5, Math.round(x * 2) / 2));

const CORE_MEALS = ['breakfast', 'lunch', 'dinner'];
/** Recipe tag a section draws from: main meals by name, every other section is a snack. */
export function slotTag(slot: MealSlot): RecipeTag {
  return CORE_MEALS.includes(slot) ? (slot as RecipeTag) : 'snack';
}

const MAIN_SHARE: Record<string, number> = { breakfast: 0.25, lunch: 0.3, dinner: 0.35 };

/**
 * How the day's calories are split across sections. Snack sections share 10% each (up to
 * 20% in total); the main meals keep their 25/30/35 balance in what is left.
 */
export function slotShares(slots: readonly MealSlot[]): Record<MealSlot, number> {
  const snacks = slots.filter((s) => !CORE_MEALS.includes(s));
  const snackTotal = snacks.length ? Math.min(0.1 * snacks.length, 0.2) : 0;
  const mains = slots.filter((s) => CORE_MEALS.includes(s));
  const mainSum = mains.reduce((t, s) => t + (MAIN_SHARE[s] ?? 0), 0) || 1;
  const out: Record<MealSlot, number> = {};
  for (const s of slots) out[s] = CORE_MEALS.includes(s) ? ((MAIN_SHARE[s] ?? 0) / mainSum) * (1 - snackTotal) : snackTotal / snacks.length;
  return out;
}

/* ───────────────────────── Plans ───────────────────────── */

export const emptyDay = (): PlanDay => ({});

export function weekDates(weekStart: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
}

export function emptyPlan(weekStart: string, now = Date.now()): MealPlan {
  return {
    id: isoWeekId(weekStart),
    weekStart,
    days: Object.fromEntries(weekDates(weekStart).map((d) => [d, emptyDay()])),
    shopping: { checked: {}, extras: [] },
    updatedAt: now,
  };
}

export function recipeItem(recipe: Recipe, servings: number, id: string, extra: Partial<PlanItem> = {}): PlanItem {
  return { id, kind: 'recipe', recipeId: recipe.id, name: recipe.name, servings, perServing: recipe.perServing, ...extra } as PlanItem;
}

/** Small deterministic PRNG so "Fill my week" is repeatable and "Shuffle" changes the seed. */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface FillOptions {
  recipes: readonly Recipe[];
  targets: { kcal: number; proteinG: number };
  /** 'empty' fills only empty slots; 'replace' also replaces anything not locked. */
  mode: 'empty' | 'replace';
  /** The user's meal sections in order (defaults to breakfast/lunch/dinner/snacks). */
  slots?: readonly MealSlot[];
  seed?: number;
  /** Reuse a batch-cook dinner as the next day's lunch. */
  leftovers?: boolean;
  newId: () => string;
}

/**
 * Fill a week: per section, choose the recipe whose scaled portion best matches that
 * section's share of the calorie target while meeting its share of protein, with a penalty
 * for repeats and a little seeded randomness for variety. Each day's dinner (or largest
 * unlocked recipe) is then nudged in half portions towards the daily target.
 */
export function fillWeek(plan: MealPlan, opts: FillOptions): MealPlan {
  const rand = mulberry32(opts.seed ?? hash(plan.id));
  const slots = opts.slots?.length ? opts.slots : MEAL_SLOTS;
  const shares = slotShares(slots);
  const targetKcal = Math.max(1, opts.targets.kcal);
  const targetProtein = Math.max(0, opts.targets.proteinG);
  const uses = new Map<string, number>();
  const days: Record<string, PlanDay> = {};
  const dates = weekDates(plan.weekStart);

  // Count recipes already kept in the plan so variety accounts for them.
  for (const d of dates) {
    for (const items of Object.values(plan.days[d] ?? {})) {
      for (const it of keep(items ?? [], opts.mode)) if (it.kind === 'recipe') uses.set(it.recipeId, (uses.get(it.recipeId) ?? 0) + 1);
    }
  }

  dates.forEach((date, di) => {
    const day: PlanDay = {};
    // Anything planned in sections the user has since removed is kept untouched.
    for (const [slot, items] of Object.entries(plan.days[date] ?? {})) if (!slots.includes(slot)) day[slot] = items;
    for (const slot of slots) {
      const kept = keep(slotItems(plan.days[date], slot), opts.mode);
      day[slot] = kept;
      if (kept.length) continue;

      if (slot === 'lunch' && opts.leftovers !== false && di > 0) {
        const prevDinner = slotItems(days[dates[di - 1]!], 'dinner').find((i) => i.kind === 'recipe' && !i.leftover);
        const recipe = prevDinner?.kind === 'recipe' ? opts.recipes.find((r) => r.id === prevDinner.recipeId) : undefined;
        if (prevDinner?.kind === 'recipe' && recipe?.tags.includes('batch') && recipe.perServing.kcal > 0) {
          // Size leftover lunch to lunch's budget rather than inheriting a balanceDay-inflated dinner portion.
          const lunchServings = roundServings((targetKcal * (shares.lunch ?? 0.3)) / recipe.perServing.kcal);
          day.lunch = [recipeItem(recipe, lunchServings, opts.newId(), { leftover: true })];
          uses.set(recipe.id, (uses.get(recipe.id) ?? 0) + 1);
          continue;
        }
      }

      const candidates = opts.recipes.filter((r) => r.tags.includes(slotTag(slot)) && r.perServing.kcal > 0);
      if (!candidates.length) continue;
      const kcalBudget = Math.max(1, targetKcal * (shares[slot] ?? 0.1));
      const proteinBudget = targetProtein * (shares[slot] ?? 0.1);
      let best: { r: Recipe; s: number; score: number } | null = null;
      for (const r of candidates) {
        const s = roundServings(kcalBudget / r.perServing.kcal);
        const m = scaleMacros(r.perServing, s);
        const score =
          Math.abs(m.kcal - kcalBudget) / kcalBudget +
          Math.max(0, proteinBudget - m.proteinG) / Math.max(proteinBudget, 1) +
          (uses.get(r.id) ?? 0) * 0.35 +
          rand() * 0.25;
        if (!best || score < best.score) best = { r, s, score };
      }
      if (best) {
        day[slot] = [recipeItem(best.r, best.s, opts.newId())];
        uses.set(best.r.id, (uses.get(best.r.id) ?? 0) + 1);
      }
    }
    days[date] = balanceDay(day, targetKcal);
  });

  return { ...plan, days, updatedAt: Date.now() };
}

function keep(items: readonly PlanItem[], mode: FillOptions['mode']): PlanItem[] {
  return mode === 'empty' ? [...items] : items.filter((i) => i.locked);
}

/** Nudge one unlocked recipe portion by ½ steps while it moves the day closer to target. */
export function balanceDay(day: PlanDay, kcalTarget: number): PlanDay {
  const order = ['dinner', 'lunch', 'breakfast', ...Object.keys(day).filter((k) => !CORE_MEALS.includes(k))];
  const adjustable = order
    .map((slot) => ({ slot, idx: slotItems(day, slot).findIndex((i) => i.kind === 'recipe' && !i.locked && !i.leftover) }))
    .find((x) => x.idx >= 0);
  if (!adjustable) return day;
  let current = day;
  for (let i = 0; i < 4; i++) {
    const total = dayTotals(current).kcal;
    const gap = kcalTarget - total;
    if (Math.abs(gap) <= kcalTarget * 0.07) break;
    const items = slotItems(current, adjustable.slot);
    const item = items[adjustable.idx];
    if (!item || item.kind !== 'recipe') break;
    const next = roundServings(item.servings + (gap > 0 ? 0.5 : -0.5));
    if (next === item.servings) break;
    const candidate = { ...current, [adjustable.slot]: items.map((it, j) => (j === adjustable.idx ? { ...item, servings: next } : it)) };
    if (Math.abs(kcalTarget - dayTotals(candidate).kcal) >= Math.abs(gap)) break;
    current = candidate;
  }
  return current;
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/* ───────────────────────── Gap filler ───────────────────────── */

const MAX_SNACK_G = 300;
const RAW_OR_COOKING =
  /\b(?:mince|fillets?|breasts?|thighs?|steaks?|chops?|raw|uncooked|flour|stock cubes?|(?:olive|vegetable|rapeseed|sunflower|cooking) oil)\b/i;
const READY_TO_EAT = /\b(?:cooked|roasted|smoked|tinned|canned|sliced|deli|jerky|biltong|wafer thin)\b/i;

function isSnackableFood(name: string): boolean {
  if (/\((raw|dry|uncooked)\)/i.test(name)) return false;
  if (RAW_OR_COOKING.test(name) && !READY_TO_EAT.test(name)) return false;
  return true;
}

export interface GapSuggestion {
  kind: 'food' | 'recipe';
  id: string;
  name: string;
  grams?: number;
  servings?: number;
  /** Foods only: nutrition per 100 g (for the plan item). */
  per100g?: FoodItem['per100g'];
  macros: Macros;
}

/**
 * What best closes the rest of a day: protein first (if short), without overshooting
 * calories. Frequent foods get a small preference.
 */
export function gapSuggestions(
  remaining: { kcal: number; proteinG: number },
  foods: readonly FoodItem[],
  recipes: readonly Recipe[],
  max = 3,
): GapSuggestion[] {
  if (remaining.kcal < 80) return [];
  const pGap = Math.max(0, remaining.proteinG);
  const options: (GapSuggestion & { score: number })[] = [];
  const score = (m: Macros, bonus = 0) =>
    Math.max(0, Math.min(pGap, 60) - m.proteinG) / Math.max(Math.min(pGap, 60), 10) + (Math.abs(remaining.kcal - m.kcal) / remaining.kcal) * 0.5 - bonus;

  for (const f of foods) {
    const p = f.per100g;
    // Ingredients that need cooking aren't a snack you can just add.
    if (p.kcal <= 0 || !isSnackableFood(f.name)) continue;
    let grams = pGap > 5 && p.proteinG >= 5 ? (pGap / p.proteinG) * 100 : (remaining.kcal / p.kcal) * 100;
    grams = Math.min(grams, ((remaining.kcal * 1.05) / p.kcal) * 100, MAX_SNACK_G);
    if (f.servingSizeG) {
      // Whole or half pack servings ("1 pot", "2 slices") rather than odd gram amounts.
      const servings = Math.max(0.5, Math.min(4, Math.floor((grams / f.servingSizeG) * 2) / 2));
      grams = servings * f.servingSizeG;
    } else {
      grams = Math.floor(grams / 10) * 10;
    }
    if (grams < 20 || grams > MAX_SNACK_G) continue;
    const macros = macrosForGrams(p, grams);
    if (macros.kcal > remaining.kcal * 1.15) continue;
    options.push({ kind: 'food', id: f.id, name: f.name, grams, per100g: p, macros, score: score(macros, Math.log10(f.useCount + 1) * 0.05) });
  }
  for (const r of recipes) {
    if (!r.tags.includes('snack') || r.perServing.kcal <= 0) continue;
    const servings = roundServings(Math.min(2, remaining.kcal / r.perServing.kcal));
    const macros = scaleMacros(r.perServing, servings);
    if (macros.kcal > remaining.kcal * 1.1) continue;
    // Snack recipes are made to be snacks, so they get a nudge over single foods.
    options.push({ kind: 'recipe', id: r.id, name: r.name, servings, macros, score: score(macros, 0.15) });
  }
  return options
    .sort((a, b) => a.score - b.score)
    .slice(0, max)
    .map(({ score: _s, ...o }) => o);
}

/* ───────────────────────── Shopping list ───────────────────────── */

export const AISLES: readonly { id: Aisle; label: string }[] = [
  { id: 'produce', label: 'Fruit & veg' },
  { id: 'meat', label: 'Meat & fish' },
  { id: 'dairy', label: 'Dairy & eggs' },
  { id: 'bakery', label: 'Bakery' },
  { id: 'dry', label: 'Rice, pasta & dry goods' },
  { id: 'tins', label: 'Tins, jars & sauces' },
  { id: 'frozen', label: 'Frozen' },
  { id: 'snacks', label: 'Snacks' },
  { id: 'drinks', label: 'Drinks' },
  { id: 'other', label: 'Other' },
];
export const AISLE_LABEL = Object.fromEntries(AISLES.map((a) => [a.id, a.label])) as Record<Aisle, string>;

// Checked in order — e.g. "frozen berries" is frozen, "tinned tuna" is a tin, not fish.
const AISLE_RULES: [Aisle, RegExp][] = [
  ['frozen', /\bfrozen\b|ice cream/],
  ['tins', /\b(?:tins?|tinned|canned|tuna|stock|sauces?|pastes?|mayo|mayonnaise|dressing|ketchup|pesto|honey|jam|oils?|vinegar|curry)\b|chopped tomato|passata|kidney|chickpea|baked bean|sweetcorn|coconut milk|peanut butter/],
  ['bakery', /\b(?:bread|wraps?|tortillas?|bagels?|pittas?|pitas?|rolls?|naan|crumpets?|croissants?|muffins?)\b/],
  ['dairy', /\b(?:milk|cheese|cheddar|parmesan|mozzarella|feta|halloumi|cottage|quark|skyr|butter|cream|eggs?)\b|yog/],
  ['meat', /\b(?:chicken|beef|pork|turkey|mince|lamb|bacon|ham|sausages?|salmon|cod|haddock|fish|prawns?|steaks?|chorizo)\b/],
  ['dry', /\b(?:oats?|rice|pasta|spaghetti|penne|rotini|fusilli|macaroni|rigatoni|orzo|noodles?|flour|granola|cereal|muesli|lentils?|quinoa|couscous|crispbread|ryvita|crackers?|croutons?|seeds?|nuts?|almonds?)\b/],
  ['drinks', /\b(?:juice|coffee|tea|water|cola|smoothie)\b/],
  ['snacks', /\b(?:chocolate|crisps|biscuits?|bars?|popcorn|sweets)\b/],
  ['produce', /apple|banana|berr|broccoli|spinach|lettuce|romaine|salad|tomato|onion|pepper|carrot|potato|mushroom|garlic|lemon|lime|avocado|cucumber|courgette|kale|grape|orange|clementine|satsuma|tangerine|mandarin|fruit|\bveg\b|vegetable|herb|ginger|celery|leek|squash|parsnip|cabbage|cauliflower|\bpeas?\b|beans?/],
];

export function guessAisle(name: string): Aisle {
  const n = name.toLowerCase();
  return AISLE_RULES.find(([, re]) => re.test(n))?.[0] ?? 'other';
}

export interface ShoppingItem {
  key: string;
  name: string;
  grams: number;
  aisle: Aisle;
  /** Recipe / plan item names that use it. */
  usedIn: string[];
}

export const aisleKey = (name: string) => name.trim().toLowerCase();

/** Every ingredient in the week, scaled by portions, merged and grouped by aisle. */
export function shoppingList(
  plan: MealPlan,
  getRecipe: (id: string) => Recipe | undefined,
  overrides: Record<string, Aisle> = {},
): { items: ShoppingItem[]; missing: string[] } {
  const map = new Map<string, ShoppingItem>();
  const missing = new Set<string>();
  const add = (ing: { foodId?: string; name: string; grams: number; aisle?: Aisle }, usedIn: string) => {
    // Merge by normalised name so starter-recipe ingredients and saved/gap-fill foods combine.
    const norm = aisleKey(ing.name);
    const key = `name:${norm}`;
    const cur = map.get(key);
    if (cur) {
      cur.grams += ing.grams;
      if (!cur.usedIn.includes(usedIn)) cur.usedIn.push(usedIn);
    } else {
      map.set(key, { key, name: ing.name, grams: ing.grams, aisle: overrides[norm] ?? ing.aisle ?? guessAisle(ing.name), usedIn: [usedIn] });
    }
  };
  for (const day of Object.values(plan.days)) {
    for (const items of Object.values(day)) {
      for (const it of items ?? []) {
        if (it.kind === 'food') {
          add({ foodId: it.foodId, name: it.name, grams: it.grams, aisle: it.aisle }, it.name);
          continue;
        }
        const r = getRecipe(it.recipeId);
        if (!r) {
          missing.add(it.name);
          continue;
        }
        const factor = it.servings / r.servings;
        r.ingredients.forEach((ing) => add({ ...ing, grams: ing.grams * factor }, r.name));
      }
    }
  }
  const order = (a: Aisle) => AISLES.findIndex((x) => x.id === a);
  const items = [...map.values()]
    .map((i) => ({ ...i, grams: Math.ceil(i.grams) }))
    .sort((a, b) => order(a.aisle) - order(b.aisle) || a.name.localeCompare(b.name));
  return { items, missing: [...missing] };
}

/** "5 g", "50 g", "460 g", "1.3 kg" — rounded up so a shopping list never under-buys. */
export function formatQty(grams: number): string {
  if (grams <= 0) return '0 g';
  if (grams < 100) return `${Math.ceil(grams / 5) * 5} g`;
  const g10 = Math.ceil(grams / 10) * 10;
  if (g10 < 1000) return `${g10} g`;
  return `${(Math.ceil(grams / 100) / 10).toFixed(1).replace(/\.0$/, '')} kg`;
}

/** Plain-text list for sharing (unticked items only). */
export function shoppingText(
  title: string,
  items: readonly ShoppingItem[],
  extras: readonly { name: string; checked: boolean }[],
  checked: Record<string, boolean>,
): string {
  const lines = [title, ''];
  for (const a of AISLES) {
    const inAisle = items.filter((i) => i.aisle === a.id && !checked[i.key]);
    if (!inAisle.length) continue;
    lines.push(a.label);
    inAisle.forEach((i) => lines.push(`- ${i.name}: ${formatQty(i.grams)}`));
    lines.push('');
  }
  const ex = extras.filter((e) => !e.checked);
  if (ex.length) {
    lines.push('Extras');
    ex.forEach((e) => lines.push(`- ${e.name}`));
  }
  return lines.join('\n').trim();
}
