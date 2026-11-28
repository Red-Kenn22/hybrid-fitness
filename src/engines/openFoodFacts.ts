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

/** Fields requested from Search-a-licious (it doesn't index nutriments). */
export const SAL_SEARCH_FIELDS = 'code,product_name,product_name_en,brands,serving_size,serving_quantity';

/**
 * Primary text search: Search-a-licious (search.openfoodfacts.org), OFF's Elasticsearch
 * service. Fast, CORS-enabled, filtered to products sold in the UK. Returns no nutrition —
 * a picked result is resolved via the cache-first barcode lookup.
 */
export function buildSearchUrl(query: string, pageSize = 20): string {
  const params = new URLSearchParams({
    q: `${query.trim()} countries:"en:united-kingdom"`,
    page_size: String(pageSize),
    langs: 'en',
    fields: SAL_SEARCH_FIELDS,
  });
  return `https://search.openfoodfacts.org/search?${params.toString()}`;
}

/**
 * Fallback: the legacy CGI search on the uk. subdomain. Includes nutriments when it
 * responds, but is frequently overloaded (503 without CORS headers).
 */
export function buildLegacySearchUrl(query: string, pageSize = 20): string {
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

interface RequestOpts {
  fetchImpl?: FetchLike;
  limiter?: RateLimiter;
  now?: number;
  /** Defaults to navigator.onLine where available. */
  online?: boolean;
}

const isOnline = (opts: RequestOpts) =>
  opts.online ?? (typeof navigator !== 'undefined' && 'onLine' in navigator ? navigator.onLine : true);

/**
 * A failed fetch can't tell "offline" from "server error without CORS headers" (OFF's
 * 503 page has none), so word the message from the device's connectivity instead.
 */
export function unreachableMessage(online: boolean): string {
  return online
    ? 'Open Food Facts isn’t responding right now (their servers may be busy). Try again in a minute, or add it as a custom food.'
    : 'You’re offline — Open Food Facts needs a connection. You can still add a custom food.';
}

function httpErrorMessage(status: number): string {
  return status >= 500
    ? 'Open Food Facts is busy right now. Try again in a minute, or add it as a custom food.'
    : `Open Food Facts returned an error (${status}).`;
}

export async function fetchProductByBarcode(barcode: string, opts: RequestOpts = {}): Promise<LookupResult> {
  if (!isValidBarcode(barcode)) return { status: 'error', message: 'That doesn’t look like a valid barcode.' };
  const limiter = opts.limiter ?? productLimiter;
  const slot = limiter.tryAcquire();
  if (!slot.ok) return { status: 'rate_limited', retryInMs: slot.retryInMs };
  const fetchImpl: FetchLike = opts.fetchImpl ?? ((u, i) => fetch(u, i));
  try {
    const res = await fetchImpl(buildProductUrl(barcode));
    if (res.status === 404) return { status: 'not_found' };
    if (!res.ok) return { status: 'error', message: httpErrorMessage(res.status) };
    const data = (await res.json()) as OffProductResponse;
    return interpretProductResponse(data, barcode, opts.now);
  } catch {
    return { status: 'error', message: unreachableMessage(isOnline(opts)) };
  }
}

/**
 * A text-search result. `food` is present only when the source included nutrition
 * (legacy fallback); otherwise resolve it with a barcode lookup when the user picks it.
 */
export interface SearchHit {
  code: string;
  name: string;
  brand?: string;
  servingLabel?: string;
  food?: FoodItem;
}

export type SearchResult =
  | { status: 'ok'; hits: SearchHit[] }
  | { status: 'rate_limited'; retryInMs: number }
  | { status: 'error'; message: string };

/** Search-a-licious brands come as tags like "xx:Aldi Specially Selected". */
export function cleanBrand(brands: unknown): string | undefined {
  const first = Array.isArray(brands) ? brands[0] : typeof brands === 'string' ? brands.split(',')[0] : undefined;
  if (typeof first !== 'string') return undefined;
  const cleaned = first.replace(/^[a-z]{2}:/, '').trim();
  return cleaned || undefined;
}

interface SalHit {
  code?: unknown;
  product_name?: unknown;
  product_name_en?: unknown;
  brands?: unknown;
  serving_size?: unknown;
}

export function parseSearchHits(data: { hits?: SalHit[] }): SearchHit[] {
  const out: SearchHit[] = [];
  const seen = new Set<string>();
  for (const h of data.hits ?? []) {
    const code = typeof h.code === 'string' ? h.code.trim() : '';
    const rawName = typeof h.product_name_en === 'string' && h.product_name_en.trim() ? h.product_name_en : h.product_name;
    const name = typeof rawName === 'string' ? rawName.trim() : '';
    if (!isValidBarcode(code) || !name || seen.has(code)) continue;
    seen.add(code);
    const hit: SearchHit = { code, name };
    const brand = cleanBrand(h.brands);
    if (brand) hit.brand = brand;
    if (typeof h.serving_size === 'string' && h.serving_size.trim()) hit.servingLabel = h.serving_size.trim();
    out.push(hit);
  }
  return out;
}

export function parseLegacySearch(data: { products?: OffProduct[] }, now = Date.now()): SearchHit[] {
  return (data.products ?? [])
    .filter((p): p is OffProduct & { code: string } => typeof p.code === 'string' && isValidBarcode(p.code))
    .map((p) => normaliseOffProduct(p, p.code, now))
    .filter((f): f is FoodItem => f !== null)
    .map((food) => {
      const hit: SearchHit = { code: food.barcode as string, name: food.name, food };
      if (food.brand) hit.brand = food.brand;
      if (food.servingLabel) hit.servingLabel = food.servingLabel;
      return hit;
    });
}

/**
 * Explicit (button-triggered) text search. Tries Search-a-licious first and falls back to
 * the legacy endpoint once; a single user search consumes one rate-limit slot.
 */
export async function searchProducts(query: string, opts: RequestOpts = {}): Promise<SearchResult> {
  if (query.trim().length < 2) return { status: 'ok', hits: [] };
  const limiter = opts.limiter ?? searchLimiter;
  const slot = limiter.tryAcquire();
  if (!slot.ok) return { status: 'rate_limited', retryInMs: slot.retryInMs };
  const fetchImpl: FetchLike = opts.fetchImpl ?? ((u, i) => fetch(u, i));

  let lastStatus: number | null = null;
  try {
    const res = await fetchImpl(buildSearchUrl(query));
    if (res.ok) return { status: 'ok', hits: parseSearchHits((await res.json()) as { hits?: SalHit[] }) };
    lastStatus = res.status;
  } catch {
    /* fall through to legacy */
  }
  try {
    const res = await fetchImpl(buildLegacySearchUrl(query));
    if (res.ok) return { status: 'ok', hits: parseLegacySearch((await res.json()) as { products?: OffProduct[] }, opts.now) };
    lastStatus = res.status;
  } catch {
    /* both failed */
  }
  return { status: 'error', message: lastStatus !== null ? httpErrorMessage(lastStatus) : unreachableMessage(isOnline(opts)) };
}
