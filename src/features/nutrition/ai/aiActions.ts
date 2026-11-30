import { extractJson, matchFood, parseLabel, parsePlate, parseRecipeImport, type EstimatedItem, type ImportedRecipe, type LabelResult } from '../../../engines/aiParse';
import { perServing } from '../../../engines/mealPlanner';
import { generate } from '../../../lib/gemini';
import { imageForAi } from '../../../lib/images';
import type { FoodItem, Recipe, RecipeIngredient } from '../../../types';

const NUTRIENTS = '{"kcal": number, "kj": number or null, "protein": number, "carbs": number, "fat": number, "fibre": number}';

export async function readLabel(photo: Blob): Promise<LabelResult> {
  const image = await imageForAi(photo);
  const text = await generate({
    json: true,
    images: [image],
    prompt: `You are reading a photo of a UK food packet's nutrition information.
Return JSON only, exactly this shape:
{"name": "product name if visible, else empty", "brand": "brand if visible, else empty", "per100g": ${NUTRIENTS}, "servingSizeG": number or null}
Rules: use the per 100 g (or per 100 ml) column. "carbs" is total carbohydrate, not "of which sugars". "fat" is total fat, not saturates.
If only per-serving values are shown, convert them to per 100 g using the stated serving size. Numbers only, no units. Use null for anything not shown.`,
  });
  return parseLabel(extractJson(text));
}

export async function estimatePlate(photo: Blob, note: string): Promise<EstimatedItem[]> {
  const image = await imageForAi(photo);
  const text = await generate({
    json: true,
    images: [image],
    prompt: `Estimate what is on this plate for a UK calorie-tracking app.
Return JSON only: {"items": [{"name": "short generic British name", "grams": estimated weight as served, "per100g": ${NUTRIENTS}, "confidence": "high" | "medium" | "low"}]}
List each component separately (e.g. rice, chicken, sauce, vegetables). Include visible oil, butter, sauces or dressings as their own items.
Estimate portion weights carefully using the plate and cutlery for scale. per100g values are for the food as served (cooked).${note.trim() ? `\nThe person adds: "${note.trim().slice(0, 300)}"` : ''}`,
  });
  return parsePlate(extractJson(text));
}

export async function importRecipeFromUrl(url: string): Promise<ImportedRecipe> {
  const text = await generate({
    urlContext: true,
    prompt: `Read the recipe at this web page: ${url}
Return JSON only (no other text), exactly this shape:
{"name": string, "servings": number, "ingredients": [{"name": "British ingredient name", "grams": number, "per100g": ${NUTRIENTS}}], "steps": [string]}
Rules:
- Convert every quantity to grams, estimating where needed (1 large egg ≈ 58 g, 1 tbsp oil ≈ 14 g, 1 tsp ≈ 5 g, 1 medium onion ≈ 150 g, 1 cup dry rice ≈ 185 g). Skip water and "salt and pepper to taste".
- Every ingredient's grams and per100g MUST match the same state: default to as-bought / raw / dry weights and typical UK as-bought per100g values. If the recipe specifically lists a pre-cooked ingredient (e.g. "1 cup cooked rice"), use cooked grams (~160 g) AND cooked per100g (~130 kcal) and name it accordingly (e.g. "Cooked rice").
- Keep the method short: one step per item, in your own words.
- If the page can't be accessed or isn't a recipe, return {"error": "short reason"}.`,
  });
  return parseRecipeImport(extractJson(text));
}

/** Turn an imported recipe into an editable draft, using your saved foods where they match. */
export function draftFromImport(r: ImportedRecipe, foods: readonly FoodItem[]): Recipe {
  const ingredients: RecipeIngredient[] = r.ingredients.map((i) => {
    const f = matchFood(i.name, foods);
    return f ? { foodId: f.id, name: f.name, grams: i.grams, per100g: f.per100g } : { name: i.name, grams: i.grams, per100g: i.per100g };
  });
  const now = Date.now();
  return { id: '', name: r.name, servings: r.servings, ingredients, steps: r.steps, tags: [], perServing: perServing(ingredients, r.servings), source: 'custom', createdAt: now, updatedAt: now };
}
