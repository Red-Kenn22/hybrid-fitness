import { describe, expect, it, vi } from 'vitest';
import {
  buildProductUrl,
  buildSearchUrl,
  fetchProductByBarcode,
  interpretProductResponse,
  isValidBarcode,
  normaliseNutriments,
  normaliseOffProduct,
  parseServingGrams,
  searchProducts,
} from './openFoodFacts';
import { createRateLimiter } from './rateLimit';

const okResponse = (body: unknown, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
});

describe('URLs', () => {
  it('uses the trimmed v2 product endpoint', () => {
    expect(buildProductUrl('5000112637922')).toBe(
      'https://world.openfoodfacts.org/api/v2/product/5000112637922.json?fields=product_name,brands,serving_size,serving_quantity,nutriments',
    );
  });

  it('searches the UK subdomain with trimmed fields', () => {
    const url = buildSearchUrl('greek yoghurt');
    expect(url.startsWith('https://uk.openfoodfacts.org/cgi/search.pl?')).toBe(true);
    expect(url).toContain('search_terms=greek+yoghurt');
    expect(url).toContain('json=1');
  });

  it('validates barcodes', () => {
    expect(isValidBarcode('5000112637922')).toBe(true);
    expect(isValidBarcode('12345678')).toBe(true);
    expect(isValidBarcode('1234')).toBe(false);
    expect(isValidBarcode('abc12345678')).toBe(false);
  });
});

describe('normaliseNutriments', () => {
  it('uses energy-kcal_100g when present', () => {
    const n = normaliseNutriments({
      'energy-kcal_100g': 59,
      'energy_100g': 247,
      proteins_100g: 10.3,
      carbohydrates_100g: 3.6,
      fat_100g: 0.4,
      fiber_100g: 0,
    });
    expect(n).toMatchObject({ kcal: 59, proteinG: 10.3, carbsG: 3.6, fatG: 0.4, fibreG: 0 });
  });

  it('falls back to kJ × 0.239006 when kcal is missing', () => {
    const n = normaliseNutriments({ energy_100g: 1569, proteins_100g: 11 });
    expect(n?.kcal).toBe(Math.round(1569 * 0.239006)); // 375
    expect(n?.kcal).toBe(375);
  });

  it('accepts energy-kj_100g as a kJ source too', () => {
    expect(normaliseNutriments({ 'energy-kj_100g': 1000 })?.kcal).toBe(239);
  });

  it('parses numeric strings and defaults missing macros to 0', () => {
    const n = normaliseNutriments({ 'energy-kcal_100g': '120', proteins_100g: '4,5' });
    expect(n).toMatchObject({ kcal: 120, proteinG: 4.5, carbsG: 0, fatG: 0, fibreG: 0 });
  });

  it('derives salt from sodium when salt is absent', () => {
    expect(normaliseNutriments({ 'energy-kcal_100g': 10, sodium_100g: 0.4 })?.saltG).toBe(1);
  });

  it('returns null when there is no energy value at all', () => {
    expect(normaliseNutriments({ proteins_100g: 5 })).toBeNull();
    expect(normaliseNutriments(undefined)).toBeNull();
  });
});

describe('parseServingGrams', () => {
  it('prefers serving_quantity', () => {
    expect(parseServingGrams({ serving_quantity: 40, serving_size: '1 slice (36 g)' })).toBe(40);
    expect(parseServingGrams({ serving_quantity: '30' })).toBe(30);
  });

  it('falls back to parsing serving_size', () => {
    expect(parseServingGrams({ serving_size: '1 slice (36 g)' })).toBe(36);
    expect(parseServingGrams({ serving_size: '250ml' })).toBe(250);
    expect(parseServingGrams({ serving_size: '1 bar' })).toBeUndefined();
  });
});

describe('normaliseOffProduct', () => {
  it('builds a per-100g FoodItem keyed by ean_{barcode}', () => {
    const food = normaliseOffProduct(
      {
        product_name: 'Porridge Oats',
        brands: 'Brand A, Brand B',
        serving_size: '40 g',
        serving_quantity: 40,
        nutriments: { energy_100g: 1569, proteins_100g: 11, carbohydrates_100g: 60, fat_100g: 8, fiber_100g: 9 },
      },
      '5000000000001',
      1000,
    );
    expect(food).toEqual({
      id: 'ean_5000000000001',
      name: 'Porridge Oats',
      brand: 'Brand A',
      barcode: '5000000000001',
      source: 'off',
      per100g: { kcal: 375, proteinG: 11, carbsG: 60, fatG: 8, fibreG: 9 },
      servingSizeG: 40,
      servingLabel: '40 g',
      useCount: 0,
      lastUsedAt: 0,
      createdAt: 1000,
    });
  });

  it('rejects products without a name or energy', () => {
    expect(normaliseOffProduct({ nutriments: { 'energy-kcal_100g': 100 } }, '12345678')).toBeNull();
    expect(normaliseOffProduct({ product_name: 'Mystery', nutriments: {} }, '12345678')).toBeNull();
  });
});

describe('interpretProductResponse', () => {
  it('treats HTTP 200 with status 0 as not found', () => {
    expect(interpretProductResponse({ status: 0 }, '12345678')).toEqual({ status: 'not_found' });
  });

  it('treats status 1 without a product as not found', () => {
    expect(interpretProductResponse({ status: 1 }, '12345678')).toEqual({ status: 'not_found' });
  });

  it('flags products missing nutrition as incomplete', () => {
    expect(interpretProductResponse({ status: 1, product: { product_name: 'Crisps' } }, '12345678')).toEqual({
      status: 'incomplete',
      name: 'Crisps',
    });
  });
});

describe('fetchProductByBarcode', () => {
  it('returns found for a valid product', async () => {
    const fetchImpl = vi.fn(async () =>
      okResponse({ status: 1, product: { product_name: 'Milk', nutriments: { 'energy-kcal_100g': 50 } } }),
    );
    const r = await fetchProductByBarcode('12345678', { fetchImpl, limiter: createRateLimiter(15, 60_000) });
    expect(r.status).toBe('found');
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it('returns not_found for { status: 0 } responses', async () => {
    const fetchImpl = vi.fn(async () => okResponse({ status: 0, status_verbose: 'product not found' }));
    const r = await fetchProductByBarcode('12345678', { fetchImpl, limiter: createRateLimiter(15, 60_000) });
    expect(r).toEqual({ status: 'not_found' });
  });

  it('returns an error when offline', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    const r = await fetchProductByBarcode('12345678', { fetchImpl, limiter: createRateLimiter(15, 60_000) });
    expect(r.status).toBe('error');
  });

  it('refuses invalid barcodes without calling the network', async () => {
    const fetchImpl = vi.fn();
    const r = await fetchProductByBarcode('abc', { fetchImpl, limiter: createRateLimiter(15, 60_000) });
    expect(r.status).toBe('error');
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('enforces the 15 lookups/min limit client-side', async () => {
    let t = 0;
    const limiter = createRateLimiter(15, 60_000, () => t);
    const fetchImpl = vi.fn(async () => okResponse({ status: 0 }));
    for (let i = 0; i < 15; i++) await fetchProductByBarcode('12345678', { fetchImpl, limiter });
    const blocked = await fetchProductByBarcode('12345678', { fetchImpl, limiter });
    expect(blocked.status).toBe('rate_limited');
    expect(fetchImpl).toHaveBeenCalledTimes(15);
    t = 60_000;
    expect((await fetchProductByBarcode('12345678', { fetchImpl, limiter })).status).toBe('not_found');
  });
});

describe('searchProducts', () => {
  it('normalises results and drops unusable products', async () => {
    const fetchImpl = vi.fn(async () =>
      okResponse({
        products: [
          { code: '12345678', product_name: 'Yoghurt', nutriments: { 'energy-kcal_100g': 60 } },
          { code: '87654321', product_name: 'No energy', nutriments: {} },
          { product_name: 'No code', nutriments: { 'energy-kcal_100g': 1 } },
        ],
      }),
    );
    const r = await searchProducts('yoghurt', { fetchImpl, limiter: createRateLimiter(10, 60_000) });
    expect(r.status).toBe('ok');
    if (r.status === 'ok') expect(r.foods.map((f) => f.id)).toEqual(['ean_12345678']);
  });

  it('enforces the 10 searches/min limit', async () => {
    const limiter = createRateLimiter(10, 60_000, () => 0);
    const fetchImpl = vi.fn(async () => okResponse({ products: [] }));
    for (let i = 0; i < 10; i++) await searchProducts('milk', { fetchImpl, limiter });
    expect((await searchProducts('milk', { fetchImpl, limiter })).status).toBe('rate_limited');
  });

  it('does not call the network for very short queries', async () => {
    const fetchImpl = vi.fn();
    await searchProducts('a', { fetchImpl, limiter: createRateLimiter(10, 60_000) });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
