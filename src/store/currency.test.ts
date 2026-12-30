import { describe, expect, it } from 'vitest';
import { estimateOrderTotals, formatCurrency, FREE_SHIPPING_THRESHOLD_USD, isCurrencyCode } from './currency';

describe('currency helpers', () => {
  it('validates supported currency codes and formats converted values', () => {
    expect(isCurrencyCode('USD')).toBe(true);
    expect(isCurrencyCode('INR')).toBe(true);
    expect(isCurrencyCode('XYZ')).toBe(false);
    expect(formatCurrency(100, 'USD')).toBe('$100.00');
    expect(formatCurrency(100, 'EUR')).toBe('€92.00');
    expect(formatCurrency(10, 'INR')).toBe('₹840');
  });

  it('estimates shipping, free-shipping threshold, tax, and total accurately', () => {
    const belowThreshold = estimateOrderTotals(50, 10);
    expect(belowThreshold.shipping).toBe(6);
    expect(belowThreshold.qualifiesForFreeShipping).toBe(false);
    expect(belowThreshold.amountToFreeShipping).toBe(25);
    expect(belowThreshold.tax).toBe(3.2);
    expect(belowThreshold.estimatedTotal).toBe(49.2);

    const freeShip = estimateOrderTotals(FREE_SHIPPING_THRESHOLD_USD, 0);
    expect(freeShip.shipping).toBe(0);
    expect(freeShip.qualifiesForFreeShipping).toBe(true);
    expect(freeShip.amountToFreeShipping).toBe(0);
  });
});
