import { describe, expect, it, vi } from 'vitest';
import {
  buildLegacySearchUrl,
  buildProductUrl,
  buildSearchUrl,
  cleanBrand,
  parseLegacySearch,
  parseSearchHits,
  unreachableMessage,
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

  it('searches Search-a-licious filtered to UK products', () => {
    const url = new URL(buildSearchUrl(' greek yoghurt '));
    expect(url.origin + url.pathname).toBe('https://search.openfoodfacts.org/search');
    expect(url.searchParams.get('q')).toBe('greek yoghurt countries:"en:united-kingdom"');
    expect(url.searchParams.get('fields')).toBe('code,product_name,product_name_en,brands,serving_size,serving_quantity');
  });

  it('keeps the legacy UK CGI search as a fallback URL', () => {
    const url = buildLegacySearchUrl('greek yoghurt');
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

  it('says "offline" only when the device is offline', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    const offline = await fetchProductByBarcode('12345678', { fetchImpl, limiter: createRateLimiter(15, 60_000), online: false });
    expect(offline).toEqual({ status: 'error', message: unreachableMessage(false) });
    // Online but blocked (e.g. OFF 503 page without CORS headers) → "not responding", not "offline".
    const online = await fetchProductByBarcode('12345678', { fetchImpl, limiter: createRateLimiter(15, 60_000), online: true });
    expect(online).toEqual({ status: 'error', message: unreachableMessage(true) });
    expect(unreachableMessage(true)).not.toMatch(/offline/i);
  });

  it('reports 5xx responses as OFF being busy', async () => {
    const fetchImpl = vi.fn(async () => okResponse('<html>', 503));
    const r = await fetchProductByBarcode('12345678', { fetchImpl, limiter: createRateLimiter(15, 60_000) });
    expect(r.status === 'error' && r.message).toMatch(/busy/);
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

describe('search result parsing', () => {
  it('cleans Search-a-licious brand tags', () => {
    expect(cleanBrand(['xx:Aldi Specially Selected', 'xx:Aldi'])).toBe('Aldi Specially Selected');
    expect(cleanBrand('Warburtons, Other')).toBe('Warburtons');
    expect(cleanBrand(undefined)).toBeUndefined();
  });

  it('parses hits, preferring English names and dropping invalid or duplicate codes', () => {
    const hits = parseSearchHits({
      hits: [
        { code: '4069365234716', product_name: 'Pain', product_name_en: 'White Sourdough Toasting Loaf', brands: ['xx:Specially Selected'], serving_size: '1 slice (46 g)' },
        { code: '4069365234716', product_name: 'Duplicate' },
        { code: 'abc', product_name: 'Bad code' },
        { code: '12345678', product_name: '' },
      ],
    });
    expect(hits).toEqual([
      { code: '4069365234716', name: 'White Sourdough Toasting Loaf', brand: 'Specially Selected', servingLabel: '1 slice (46 g)' },
    ]);
  });

  it('turns legacy results into hits that already carry nutrition', () => {
    const hits = parseLegacySearch(
      {
        products: [
          { code: '12345678', product_name: 'Yoghurt', nutriments: { 'energy-kcal_100g': 60 } },
          { code: '87654321', product_name: 'No energy', nutriments: {} },
          { product_name: 'No code', nutriments: { 'energy-kcal_100g': 1 } },
        ],
      },
      1000,
    );
    expect(hits.map((h) => [h.code, h.food?.per100g.kcal])).toEqual([['12345678', 60]]);
  });
});

describe('searchProducts', () => {
  const salBody = { hits: [{ code: '12345678', product_name: 'Sourdough toast' }] };

  it('uses Search-a-licious when it responds', async () => {
    const fetchImpl = vi.fn(async (_url: string) => okResponse(salBody));
    const r = await searchProducts('sourdough', { fetchImpl, limiter: createRateLimiter(10, 60_000) });
    expect(r).toEqual({ status: 'ok', hits: [{ code: '12345678', name: 'Sourdough toast' }] });
    expect(fetchImpl).toHaveBeenCalledOnce();
    expect(String(fetchImpl.mock.calls[0]?.[0])).toContain('search.openfoodfacts.org');
  });

  it('falls back to the legacy search when Search-a-licious fails', async () => {
    const fetchImpl = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(okResponse({ products: [{ code: '12345678', product_name: 'Yoghurt', nutriments: { 'energy-kcal_100g': 60 } }] }));
    const r = await searchProducts('yoghurt', { fetchImpl, limiter: createRateLimiter(10, 60_000) });
    expect(r.status === 'ok' && r.hits[0]?.food?.per100g.kcal).toBe(60);
    expect(String(fetchImpl.mock.calls[1]?.[0])).toContain('uk.openfoodfacts.org/cgi/search.pl');
  });

  it('reports "busy" (not "offline") when both endpoints return 503', async () => {
    const fetchImpl = vi.fn(async () => okResponse('<html>', 503));
    const r = await searchProducts('milk', { fetchImpl, limiter: createRateLimiter(10, 60_000), online: true });
    expect(r.status === 'error' && r.message).toMatch(/busy/);
  });

  it('reports "not responding" when both requests are blocked while online', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    const r = await searchProducts('milk', { fetchImpl, limiter: createRateLimiter(10, 60_000), online: true });
    expect(r).toEqual({ status: 'error', message: unreachableMessage(true) });
  });

  it('uses one rate-limit slot per search even when falling back', async () => {
    const limiter = createRateLimiter(10, 60_000, () => 0);
    const fetchImpl = vi.fn().mockRejectedValueOnce(new TypeError('x')).mockResolvedValueOnce(okResponse({ products: [] }));
    await searchProducts('milk', { fetchImpl, limiter });
    expect(limiter.remaining()).toBe(9);
  });

  it('enforces the 10 searches/min limit', async () => {
    const limiter = createRateLimiter(10, 60_000, () => 0);
    const fetchImpl = vi.fn(async () => okResponse({ hits: [] }));
    for (let i = 0; i < 10; i++) await searchProducts('milk', { fetchImpl, limiter });
    expect((await searchProducts('milk', { fetchImpl, limiter })).status).toBe('rate_limited');
  });

  it('does not call the network for very short queries', async () => {
    const fetchImpl = vi.fn();
    await searchProducts('a', { fetchImpl, limiter: createRateLimiter(10, 60_000) });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
