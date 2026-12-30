import { describe, expect, it } from 'vitest';
import { addToCart, cartLineKey } from './commerce';
import { loyaltyDiscount, maximumRedeemablePoints } from './loyalty';
import { filterProducts, products, recommendProducts } from '../data/products';

describe('loyalty & cart bulk add regressions', () => {
  it('adds bulk quantities atomically and caps at 50 units per color', () => {
    const start = addToCart({}, 'everyday-tote', 'Olive', 45);
    const key = cartLineKey('everyday-tote', 'Olive');
    expect(start[key]).toBe(45);

    const capped = addToCart(start, 'everyday-tote', 'Olive', 10);
    expect(capped[key]).toBe(50);

    const invalid = addToCart({}, 'everyday-tote', 'Natural', 0);
    expect(invalid[cartLineKey('everyday-tote', 'Natural')]).toBe(1);
  });

  it('bounds redeemable loyalty points and calculates discount safely', () => {
    expect(maximumRedeemablePoints(5000, 100, 100, 20)).toBe(2000);
    expect(maximumRedeemablePoints(500, 100, 100, 20)).toBe(500);
    expect(maximumRedeemablePoints(-10, 100, 100, 20)).toBe(0);
    expect(loyaltyDiscount(1550, 100)).toBe(15.5);
    expect(loyaltyDiscount(NaN, 100)).toBe(0);
  });

  it('filters and recommends products with category and price-band signals', () => {
    const homeUnder50 = filterProducts('', 'Home', 'price-low', products, 50);
    expect(homeUnder50.length).toBeGreaterThan(0);
    expect(homeUnder50.every((p) => p.category === 'Home' && p.price <= 50)).toBe(true);

    const recs = recommendProducts(products, {
      viewedIds: ['clay-catchall'],
      wishlistIds: [],
      purchasedIds: [],
    }, 3);
    expect(recs.length).toBe(3);
    expect(recs.some((p) => p.id === 'clay-catchall')).toBe(false);
    expect(recs[0].category).toBe('Home');
  });
});
