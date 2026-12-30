// Runtime validation coverage for: local cart, wishlist, catalog, and checkout behavior
import { describe, expect, it } from 'vitest';
import { categories, filterProducts, products, recommendProducts } from '../data/products';
import {
  addRecentlyViewed,
  addToCart,
  cartLineKey,
  changeCartQuantity,
  initialStoreData,
  isStoreData,
  mergeShoppingData,
  normalizeCartVariants,
  normalizeStoreData,
  parseCartLineKey,
  saveSearch,
  toggleWishlist,
} from './commerce';
import { loyaltyDiscount, maximumRedeemablePoints } from './loyalty';

describe('local shopping behavior', () => {
  it('filters by category and search text, then sorts by price', () => {
    const results = filterProducts('the', 'Bags', 'price-low');

    expect(results.length).toBeGreaterThan(0);
    expect(results.every((product) => product.category === 'Bags')).toBe(true);
    expect(results.every((product) => `${product.name} ${product.description}`.toLowerCase().includes('the'))).toBe(true);
    expect(results.map((product) => product.price)).toEqual(
      [...results].map((product) => product.price).sort((a, b) => a - b),
    );
    expect(categories).toContain('Bags');
  });

  it('applies price and confirmed-stock filters without treating unknown stock as available', () => {
    const items = products.slice(0, 3).map((product, index) => ({
      ...product,
      price: 20 + index * 20,
      stockQuantity: index === 0 ? 4 : index === 1 ? 0 : null,
    }));

    expect(filterProducts('', 'All', 'featured', items, 25, true).map((item) => item.id))
      .toEqual([items[0].id]);
    expect(filterProducts('', 'All', 'featured', items, null, true).map((item) => item.id))
      .toEqual([items[0].id]);
  });

  it('filters by minimum rating and sorts the highest-rated products first', () => {
    const items = products.slice(0, 3).map((product, index) => ({
      ...product,
      averageRating: index === 0 ? 4.2 : index === 1 ? 4.8 : 0,
      reviewCount: index === 0 ? 20 : index === 1 ? 2 : 0,
    }));

    expect(filterProducts('', 'All', 'rating-high', items, null, false, 4)
      .map((product) => product.id)).toEqual([items[1].id, items[0].id]);
  });

  it('updates cart quantities, removes zero-quantity items, and toggles saved items', () => {
    const line = cartLineKey(products[0].id, 'Natural');
    const cart = addToCart(addToCart({}, products[0].id, 'Natural'), products[0].id, 'Natural');
    expect(cart[line]).toBe(2);
    let cappedCart: ReturnType<typeof addToCart> = {};
    for (let index = 0; index < 60; index += 1) {
      cappedCart = addToCart(cappedCart, products[0].id, 'Natural');
    }
    expect(cappedCart[line]).toBe(50);
    expect(changeCartQuantity(cart, line, -1)[line]).toBe(1);
    expect(changeCartQuantity(cart, line, -2)[line]).toBeUndefined();
    expect(parseCartLineKey(line)).toEqual({ productId: products[0].id, color: 'Natural' });

    expect(toggleWishlist([], products[1].id)).toEqual([products[1].id]);
    expect(toggleWishlist([products[1].id], products[1].id)).toEqual([]);
  });

  it('migrates legacy cart lines and merges guest shopping data without exceeding the quantity cap', () => {
    const legacyCart = normalizeCartVariants(
      { [products[0].id]: 2 },
      products,
    );
    const firstColor = cartLineKey(products[0].id, products[0].colors[0]);
    expect(legacyCart).toEqual({ [firstColor]: 2 });

    const merged = mergeShoppingData(
      { cart: { [firstColor]: 45 }, wishlist: [products[0].id] },
      { cart: { [firstColor]: 10 }, wishlist: [products[1].id] },
    );
    expect(merged.cart[firstColor]).toBe(50);
    expect(merged.wishlist).toEqual([products[1].id, products[0].id]);
  });

  it('recommends available items from categories a customer has viewed, saved, or bought', () => {
    const recommendations = recommendProducts(products, {
      viewedIds: ['form-ceramic-set'],
      wishlistIds: [],
      purchasedIds: [],
    });
    expect(recommendations.length).toBeGreaterThan(0);
    expect(recommendations[0].category).toBe('Home');
    expect(recommendations.some((product) => product.id === 'form-ceramic-set')).toBe(false);
  });

  it('accepts valid persisted state and rejects malformed cart and order data', () => {
    expect(isStoreData(initialStoreData)).toBe(true);
    expect(isStoreData({ ...initialStoreData, cart: { [products[0].id]: 'two' } })).toBe(false);
    expect(isStoreData({ ...initialStoreData, wishlist: [42] })).toBe(false);
  });

  it('migrates older saved state and bounds recent products and saved searches', () => {
    const oldState = normalizeStoreData({ cart: {}, wishlist: [products[0].id] });
    expect(oldState).toEqual({ ...initialStoreData, wishlist: [products[0].id] });
    expect(addRecentlyViewed(['a', 'b'], 'a')).toEqual(['a', 'b']);

    const searches = Array.from({ length: 10 }, (_, index) => ({
      query: `query-${index}`,
      category: 'All',
      maxPrice: null,
      onlyInStock: false,
      minRating: null,
      sort: 'featured' as const,
    }));
    expect(saveSearch(searches, 'query-0', 'All')).toHaveLength(10);
    expect(saveSearch(searches, 'new', 'All')[0]).toEqual({
      query: 'new',
      category: 'All',
      maxPrice: null,
      onlyInStock: false,
      minRating: null,
      sort: 'featured',
    });
  });

  it('persists rating filters and safely restores older saved searches', () => {
    const saved = saveSearch([], '  home  ', 'Home', null, true, 'rating-high', 4);
    expect(saved[0]).toEqual({
      query: 'home',
      category: 'Home',
      maxPrice: null,
      onlyInStock: true,
      minRating: 4,
      sort: 'rating-high',
    });
    expect(normalizeStoreData({
      cart: {},
      wishlist: [],
      savedSearches: [{ query: 'old', category: 'All', sort: 'price-low' }],
    })?.savedSearches[0]).toEqual({
      query: 'old',
      category: 'All',
      maxPrice: null,
      onlyInStock: false,
      minRating: null,
      sort: 'price-low',
    });
  });

  it('caps loyalty redemption by both available points and the order subtotal', () => {
    expect(maximumRedeemablePoints(2_000, 50, 100, 20)).toBe(1_000);
    expect(maximumRedeemablePoints(200, 50, 100, 20)).toBe(200);
    expect(maximumRedeemablePoints(500, 0.99, 100, 20)).toBe(19);
    expect(loyaltyDiscount(500, 100)).toBe(5);
    expect(loyaltyDiscount(-1, 100)).toBe(0);
  });
});
