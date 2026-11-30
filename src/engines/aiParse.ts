import type { FoodItem, NutrientsPer100g } from '../types';

/**
 * Validation for AI replies (nutrition labels, plate photos, recipe pages). Models
 * sometimes wrap JSON in prose or code fences, use strings for numbers or give kJ only;
 * everything here is defensive and returns clean, bounded values or throws a readable error.
 */

/** Pull the first JSON object or array out of a model reply. */
export function extractJson(text: string): unknown {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  const src = fenced ? fenced[1]! : text;
  const start = src.search(/[[{]/);
  if (start < 0) throw new Error('The AI reply didn’t contain any data.');
  const open = src[start]!;
  const close = open === '{' ? '}' : ']';
  let depth = 0;
  let inStr = false;
  for (let i = start; i < src.length; i++) {
    const c = src[i]!;
    if (inStr) {
      if (c === '\\') i++;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === open) depth++;
    else if (c === close && --depth === 0) return JSON.parse(src.slice(start, i + 1));
  }
  throw new Error('The AI reply was cut off. Please try again.');
}

const num = (v: unknown): number | undefined => {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number.parseFloat(v.replace(',', '.')) : NaN;
  return Number.isFinite(n) && n >= 0 ? n : undefined;
};
const r1 = (n: number) => Math.round(n * 10) / 10;
const str = (v: unknown, max = 80) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** Per-100 g nutrients from loosely shaped input (kcal, or kJ converted). */
export function toPer100g(o: Record<string, unknown> | undefined): NutrientsPer100g | null {
  if (!o) return null;
  let kcal = num(o.kcal ?? o.calories ?? o.energyKcal);
  const kj = num(o.kj ?? o.energyKj);
  if (kcal === undefined && kj !== undefined) kcal = kj * 0.239006;
  if (kcal === undefined || kcal > 950) return null; // nothing edible is over ~900 kcal/100 g
  const g = (v: unknown) => Math.min(100, num(v) ?? 0);
  return {
    kcal: Math.round(kcal),
    proteinG: r1(g(o.protein ?? o.proteinG)),
    carbsG: r1(g(o.carbs ?? o.carbohydrate ?? o.carbsG)),
    fatG: r1(g(o.fat ?? o.fatG)),
    fibreG: r1(g(o.fibre ?? o.fiber ?? o.fibreG)),
  };
}

export interface LabelResult {
  name: string;
  brand: string;
  per100g: NutrientsPer100g;
  servingSizeG?: number;
}

export function parseLabel(json: unknown): LabelResult {
  const o = (json ?? {}) as Record<string, unknown>;
  const per100g = toPer100g((o.per100g ?? o.per_100g ?? o) as Record<string, unknown>);
  if (!per100g) throw new Error('Couldn’t read the per-100 g values. Try a sharper, straight-on photo of the table.');
  const out: LabelResult = { name: str(o.name), brand: str(o.brand), per100g };
  const serving = num(o.servingSizeG ?? o.serving_g);
  if (serving && serving < 2000) out.servingSizeG = Math.round(serving);
  return out;
}

export interface EstimatedItem {
  name: string;
  grams: number;
  per100g: NutrientsPer100g;
  confidence: 'high' | 'medium' | 'low';
}

export function parsePlate(json: unknown): EstimatedItem[] {
  const list = Array.isArray(json) ? json : ((json as { items?: unknown })?.items ?? []);
  if (!Array.isArray(list)) throw new Error('The AI reply wasn’t a list of foods.');
  const items = list.flatMap((raw): EstimatedItem[] => {
    const o = (raw ?? {}) as Record<string, unknown>;
    const name = str(o.name);
    const grams = num(o.grams);
    const per100g = toPer100g((o.per100g ?? o) as Record<string, unknown>);
    if (!name || !grams || grams > 2000 || !per100g) return [];
    const c = str(o.confidence).toLowerCase();
    return [{ name, grams: Math.round(grams), per100g, confidence: c === 'high' || c === 'low' ? c : 'medium' }];
  });
  if (!items.length) throw new Error('No foods were recognised in that photo.');
  return items.slice(0, 15);
}

export interface ImportedRecipe {
  name: string;
  servings: number;
  ingredients: { name: string; grams: number; per100g: NutrientsPer100g }[];
  steps: string[];
}

export function parseRecipeImport(json: unknown): ImportedRecipe {
  const o = (json ?? {}) as Record<string, unknown>;
  if (o.error) throw new Error(str(o.error, 200) || 'The page couldn’t be read.');
  const name = str(o.name, 100);
  const servings = Math.min(20, Math.max(1, Math.round(num(o.servings) ?? 1)));
  const ingredients = (Array.isArray(o.ingredients) ? o.ingredients : []).flatMap((raw) => {
    const i = (raw ?? {}) as Record<string, unknown>;
    const n = str(i.name);
    const g = num(i.grams);
    const per100g = toPer100g((i.per100g ?? i) as Record<string, unknown>);
    return n && g && g <= 5000 && per100g ? [{ name: n, grams: Math.round(g), per100g }] : [];
  });
  if (!name || !ingredients.length) throw new Error('Couldn’t find a recipe with ingredients on that page.');
  const steps = (Array.isArray(o.steps) ? o.steps : []).map((s) => str(s, 400)).filter(Boolean).slice(0, 30);
  return { name, servings, ingredients, steps };
}

const RAW = /\((raw|dry|uncooked)\)|\b(raw|uncooked|dried|dry)\b/i;
/** Naturally dry staples (often saved without "(dry)") that shouldn't match cooked plate photos. */
const DRY_STAPLE = /\b(oats|pasta|spaghetti|macaroni|penne|fusilli|noodles|couscous|quinoa|lentils|flour)\b/i;
const COOKED_HINT = /\b(cooked|boiled|ready|microwaved|prepared|porridge\s*\(made)\b/i;
/** Cooking-method and pack-size modifiers ignored when comparing core food names. */
const STOP_WORDS = new Set([
  'raw', 'dry', 'dried', 'uncooked', 'cooked', 'boiled', 'grilled', 'baked', 'fried', 'roasted',
  'steamed', 'poached', 'scrambled', 'sliced', 'diced', 'chopped', 'drained', 'large', 'medium',
  'small', 'free', 'range', 'fresh', 'plain', 'style', 'fat',
]);

function coreWords(s: string): Set<string> {
  const tokens = s
    .toLowerCase()
    .replace(/[^a-z0-9% ]/g, ' ')
    .split(/\s+/)
    .filter((w) => (/^\d+%$/.test(w) || w.length > 2) && !STOP_WORDS.has(w));
  return new Set(tokens);
}

/**
 * Best saved food for an AI-recognised name (high bidirectional word overlap), or undefined.
 * `asServed` (plate photos): the AI sees cooked food, so never match raw/dry entries or
 * naturally dry staples like porridge oats / dry pasta.
 */
export function matchFood(name: string, foods: readonly FoodItem[], opts: { asServed?: boolean } = {}): FoodItem | undefined {
  const target = coreWords(name);
  if (!target.size) return undefined;
  let best: { f: FoodItem; score: number } | undefined;
  for (const f of foods) {
    if (opts.asServed) {
      if (RAW.test(f.name)) continue;
      if (DRY_STAPLE.test(f.name) && !COOKED_HINT.test(f.name)) continue;
    }
    const w = coreWords(f.name);
    if (!w.size) continue;
    const shared = [...target].filter((t) => w.has(t) || (t.length > 3 && (w.has(t.replace(/s$/, '')) || w.has(`${t}s`)))).length;
    const targetCov = shared / target.size;
    const candCov = shared / w.size;
    if (targetCov < 0.75 || candCov < 0.6) continue;
    const score = targetCov * 0.6 + candCov * 0.4;
    if (!best || score > best.score || (score === best.score && f.useCount > best.f.useCount)) best = { f, score };
  }
  return best?.f;
}

/** Newest stable Flash model the key can use (no previews, lite, image or audio variants). */
export function pickModel(names: readonly string[]): string | undefined {
  const ids = names.map((n) => n.replace(/^models\//, ''));
  const version = (id: string) => Number(/gemini-(\d+(?:\.\d+)?)/.exec(id)?.[1] ?? 0);
  const stable = ids.filter((id) => /^gemini-\d+(\.\d+)?-flash$/.test(id)).sort((a, b) => version(b) - version(a));
  if (stable[0]) return stable[0];
  const flash = ids.filter((id) => id.includes('flash') && !/lite|image|tts|audio|live|thinking|exp/.test(id)).sort((a, b) => version(b) - version(a));
  return flash[0] ?? ids.find((id) => id.startsWith('gemini'));
}
