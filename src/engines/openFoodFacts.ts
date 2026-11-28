import type { FoodItem, NutrientsPer100g } from '../types';
import { createRateLimiter, type RateLimiter } from './rateLimit';

/**
 * Open Food Facts client (pure, fetch injected for tests).
 * Limits: 15 product lookups/min, 10 text searches/min per IP — enforced client-side
 * so we never hit OFF's own throttle.
 */

export const OFF_PRODUCT_FIELDS = 'product_name,brands,serving_size,serving_quantity,nutriments';
export const OFF_SEARCH_FIELDS = `code,${OFF_PRODUCT_FIELDS}`;
export const KJ_TO_KCAL = 0.239006;

export const productLimiter: RateLimiter = createRateLimiter(15, 60_000);
export const searchLimiter: RateLimiter = createRateLimiter(10, 60_000);

export function isValidBarcode(code: string): boolean {
  return /^\d{8,14}$/.test(code.trim());
}

export function foodIdForBarcode(barcode: string): string {
  return `ean_${barcode.trim()}`;
}

export function buildProductUrl(barcode: string): string {
  return `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(barcode.trim())}.json?fields=${OFF_PRODUCT_FIELDS}`;
}

export function buildSearchUrl(query: string, pageSize = 20): string {
  // The uk. subdomain restricts results to products sold in the UK.
  const params = new URLSearchParams({
    search_terms: query.trim(),
    search_simple: '1',
    action: 'process',
    json: '1',
    page_size: String(pageSize),
    fields: OFF_SEARCH_FIELDS,
  });
  return `https://uk.openfoodfacts.org/cgi/search.pl?${params.toString()}`;
}

type Nutriments = Record<string, unknown>;

export interface OffProduct {
  code?: string;
  product_name?: string;
  brands?: string;
  serving_size?: string;
  serving_quantity?: number | string;
  nutriments?: Nutriments;
}

export interface OffProductResponse {
  status?: number;
  product?: OffProduct;
}

function num(v: unknown): number | undefined {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v.replace(',', '.'));
    return Number.isFinite(n) ? n : undefined;
  }
  return undefined;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Normalise OFF nutriments to per-100g. Uses `energy-kcal_100g`, falling back to
 * `energy_100g` (kJ) × 0.239006. Returns null when energy is unavailable entirely.
 */
export function normaliseNutriments(n: Nutriments | undefined): NutrientsPer100g | null {
  if (!n) return null;
  let kcal = num(n['energy-kcal_100g']);
  if (kcal === undefined) {
    const kj = num(n['energy-kj_100g']) ?? num(n['energy_100g']);
    if (kj !== undefined) kcal = Math.round(kj * KJ_TO_KCAL);
  }
  if (kcal === undefined) return null;

  const salt = num(n['salt_100g']);
  const sodium = num(n['sodium_100g']);
  const out: NutrientsPer100g = {
    kcal: Math.round(kcal),
    proteinG: round1(num(n['proteins_100g']) ?? 0),
    carbsG: round1(num(n['carbohydrates_100g']) ?? 0),
    fatG: round1(num(n['fat_100g']) ?? 0),
    fibreG: round1(num(n['fiber_100g']) ?? 0),
  };
  const sugar = num(n['sugars_100g']);
  const satFat = num(n['saturated-fat_100g']);
  if (sugar !== undefined) out.sugarG = round1(sugar);
  if (satFat !== undefined) out.satFatG = round1(satFat);
  if (salt !== undefined) out.saltG = round1(salt);
  else if (sodium !== undefined) out.saltG = round1(sodium * 2.5);
  return out;
}

/** Extract grams from serving_quantity, or from a serving_size string like "1 slice (40 g)". */
export function parseServingGrams(product: Pick<OffProduct, 'serving_quantity' | 'serving_size'>): number | undefined {
  const q = num(product.serving_quantity);
  if (q !== undefined && q > 0) return q;
  const match = product.serving_size?.match(/(\d+(?:[.,]\d+)?)\s*(g|ml)\b/i);
  if (match?.[1]) {
    const n = num(match[1]);
    if (n !== undefined && n > 0) return n;
  }
  return undefined;
}

/** Convert an OFF product into a FoodItem for the personal cache. */
export function normaliseOffProduct(product: OffProduct, barcode: string, now = Date.now()): FoodItem | null {
  const per100g = normaliseNutriments(product.nutriments);
  const name = product.product_name?.trim();
  if (!per100g || !name) return null;
  const brand = product.brands?.split(',')[0]?.trim();
  const servingSizeG = parseServingGrams(product);
  const food: FoodItem = {
    id: foodIdForBarcode(barcode),
    name,
    barcode: barcode.trim(),
    source: 'off',
    per100g,
    useCount: 0,
    lastUsedAt: 0,
    createdAt: now,
  };
  if (brand) food.brand = brand;
  if (servingSizeG !== undefined) food.servingSizeG = servingSizeG;
  if (product.serving_size) food.servingLabel = product.serving_size;
  return food;
}

export type LookupResult =
  | { status: 'found'; food: FoodItem }
  | { status: 'not_found' }
  | { status: 'incomplete'; name?: string }
  | { status: 'rate_limited'; retryInMs: number }
  | { status: 'error'; message: string };

type FetchLike = (url: string, init?: RequestInit) => Promise<Pick<Response, 'ok' | 'status' | 'json'>>;

/** Interpret a v2 product response. OFF returns HTTP 200 + status 0 for unknown barcodes. */
export function interpretProductResponse(data: OffProductResponse, barcode: string, now = Date.now()): LookupResult {
  if (data.status !== 1 || !data.product) return { status: 'not_found' };
  const food = normaliseOffProduct(data.product, barcode, now);
  if (!food) {
    const result: LookupResult = { status: 'incomplete' };
    if (data.product.product_name) result.name = data.product.product_name;
    return result;
  }
  return { status: 'found', food };
}

export async function fetchProductByBarcode(
  barcode: string,
  opts: { fetchImpl?: FetchLike; limiter?: RateLimiter; now?: number } = {},
): Promise<LookupResult> {
  if (!isValidBarcode(barcode)) return { status: 'error', message: 'That doesn’t look like a valid barcode.' };
  const limiter = opts.limiter ?? productLimiter;
  const slot = limiter.tryAcquire();
  if (!slot.ok) return { status: 'rate_limited', retryInMs: slot.retryInMs };
  const fetchImpl: FetchLike = opts.fetchImpl ?? ((u, i) => fetch(u, i));
  try {
    const res = await fetchImpl(buildProductUrl(barcode));
    if (res.status === 404) return { status: 'not_found' };
    if (!res.ok) return { status: 'error', message: `Open Food Facts returned ${res.status}.` };
    const data = (await res.json()) as OffProductResponse;
    return interpretProductResponse(data, barcode, opts.now);
  } catch {
    return { status: 'error', message: 'Couldn’t reach Open Food Facts — are you offline?' };
  }
}

export type SearchResult =
  | { status: 'ok'; foods: FoodItem[] }
  | { status: 'rate_limited'; retryInMs: number }
  | { status: 'error'; message: string };

export async function searchProducts(
  query: string,
  opts: { fetchImpl?: FetchLike; limiter?: RateLimiter; now?: number } = {},
): Promise<SearchResult> {
  if (query.trim().length < 2) return { status: 'ok', foods: [] };
  const limiter = opts.limiter ?? searchLimiter;
  const slot = limiter.tryAcquire();
  if (!slot.ok) return { status: 'rate_limited', retryInMs: slot.retryInMs };
  const fetchImpl: FetchLike = opts.fetchImpl ?? ((u, i) => fetch(u, i));
  try {
    const res = await fetchImpl(buildSearchUrl(query));
    if (!res.ok) return { status: 'error', message: `Open Food Facts returned ${res.status}.` };
    const data = (await res.json()) as { products?: OffProduct[] };
    const foods = (data.products ?? [])
      .filter((p): p is OffProduct & { code: string } => typeof p.code === 'string' && isValidBarcode(p.code))
      .map((p) => normaliseOffProduct(p, p.code, opts.now))
      .filter((f): f is FoodItem => f !== null);
    return { status: 'ok', foods };
  } catch {
    return { status: 'error', message: 'Couldn’t reach Open Food Facts — are you offline?' };
  }
}
