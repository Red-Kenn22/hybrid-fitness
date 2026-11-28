export interface NutrientsPer100g {
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fibreG: number;
  sugarG?: number;
  satFatG?: number;
  saltG?: number;
}

/** Personal food cache entry. ID is `ean_{barcode}` or `custom_{uuid}`. */
export interface FoodItem {
  id: string;
  name: string;
  brand?: string;
  barcode?: string;
  source: 'off' | 'custom';
  /** All macros are stored per 100 g (or 100 ml) — never per serving. */
  per100g: NutrientsPer100g;
  /** Grams in one serving, if known. */
  servingSizeG?: number;
  /** Free-text serving label from the pack, e.g. "1 slice (40 g)". */
  servingLabel?: string;
  useCount: number;
  lastUsedAt: number;
  createdAt: number;
}
