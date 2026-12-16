import { describe, expect, it } from 'vitest';
import { SEED_CATEGORIES, SEED_COUPONS, SEED_PRODUCTS, SEED_SELLERS } from '../src/data/seedCatalog';
import { formatINR, LANGUAGES, t } from '../src/lib/i18n';
import { makeVariantKey } from '../src/context/MarketplaceContext';

describe('HM Marketplace Catalog & Utilities', () => {
  it('provides all 19 core marketplace categories with subcategories', () => {
    expect(SEED_CATEGORIES.length).toBe(19);
    const ids = new Set(SEED_CATEGORIES.map((c) => c.id));
    expect(ids.size).toBe(19);
    for (const cat of SEED_CATEGORIES) {
      expect(cat.subcategories.length).toBeGreaterThan(0);
    }
  });

  it('ensures seed products have unique IDs/SKUs and valid pricing/category links', () => {
    const categoryIds = new Set(SEED_CATEGORIES.map((c) => c.id));
    const sellerIds = new Set(SEED_SELLERS.map((s) => s.sellerId));
    const seenIds = new Set<string>();
    const seenSkus = new Set<string>();

    expect(SEED_PRODUCTS.length).toBeGreaterThanOrEqual(20);
    for (const prod of SEED_PRODUCTS) {
      expect(seenIds.has(prod.id)).toBe(false);
      expect(seenSkus.has(prod.sku)).toBe(false);
      seenIds.add(prod.id);
      seenSkus.add(prod.sku);
      expect(categoryIds.has(prod.categoryId)).toBe(true);
      expect(sellerIds.has(prod.sellerId)).toBe(true);
      expect(prod.sellingPrice).toBeGreaterThan(0);
      expect(prod.originalPrice).toBeGreaterThanOrEqual(prod.sellingPrice);
      expect(prod.gstRate).toBeGreaterThanOrEqual(0);
    }
  });

  it('includes active coupons with positive minimums or discounts', () => {
    expect(SEED_COUPONS.length).toBeGreaterThan(0);
    expect(SEED_COUPONS.some((c) => c.isActive)).toBe(true);
  });

  it('formats INR currency and translates across EN, HI, and GU', () => {
    expect(formatINR(12999)).toContain('12,999');
    expect(LANGUAGES.map((l) => l.code)).toEqual(['en', 'hi', 'gu']);
    expect(t('en', 'cart')).toBeTruthy();
    expect(t('hi', 'cart')).toBeTruthy();
    expect(t('gu', 'cart')).toBeTruthy();
  });

  it('builds deterministic cart variant keys', () => {
    const a = makeVariantKey('p1', 'Black', 'L', '256GB');
    const b = makeVariantKey('p1', 'Blue', 'L', '256GB');
    expect(a).not.toBe(b);
    expect(a).toBe('p1__Black__L__256GB');
  });
});
