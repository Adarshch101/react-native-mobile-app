export type CurrencyCode = 'USD' | 'EUR' | 'GBP' | 'INR' | 'CAD' | 'AUD';

export type CurrencyOption = {
  code: CurrencyCode;
  label: string;
  symbol: string;
  rate: number; // Estimated conversion from USD base price
};

export const CURRENCY_OPTIONS: CurrencyOption[] = [
  { code: 'USD', label: 'US Dollar', symbol: '$', rate: 1 },
  { code: 'EUR', label: 'Euro', symbol: '€', rate: 0.92 },
  { code: 'GBP', label: 'British Pound', symbol: '£', rate: 0.79 },
  { code: 'INR', label: 'Indian Rupee', symbol: '₹', rate: 84 },
  { code: 'CAD', label: 'Canadian Dollar', symbol: 'CA$', rate: 1.38 },
  { code: 'AUD', label: 'Australian Dollar', symbol: 'A$', rate: 1.52 },
];

export const FREE_SHIPPING_THRESHOLD_USD = 75;
export const STANDARD_SHIPPING_USD = 6;
export const ESTIMATED_TAX_RATE = 0.08;

const formatterCache = new Map<CurrencyCode, Intl.NumberFormat>();

export function getCurrencyOption(code: CurrencyCode): CurrencyOption {
  return CURRENCY_OPTIONS.find((option) => option.code === code) ?? CURRENCY_OPTIONS[0];
}

export function isCurrencyCode(value: unknown): value is CurrencyCode {
  return typeof value === 'string' && CURRENCY_OPTIONS.some((option) => option.code === value);
}

export function formatCurrency(amountUsd: number, code: CurrencyCode = 'USD'): string {
  const option = getCurrencyOption(code);
  let formatter = formatterCache.get(code);
  if (!formatter) {
    formatter = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: option.code,
      maximumFractionDigits: code === 'INR' ? 0 : 2,
    });
    formatterCache.set(code, formatter);
  }
  return formatter.format(amountUsd * option.rate);
}

export function estimateOrderTotals(subtotalUsd: number, discountUsd = 0) {
  const safeSubtotal = Math.max(0, subtotalUsd);
  const safeDiscount = Math.min(safeSubtotal, Math.max(0, discountUsd));
  const taxable = Math.max(0, safeSubtotal - safeDiscount);
  const shipping = safeSubtotal === 0 || safeSubtotal >= FREE_SHIPPING_THRESHOLD_USD
    ? 0
    : STANDARD_SHIPPING_USD;
  const tax = Math.round(taxable * ESTIMATED_TAX_RATE * 100) / 100;
  const estimatedTotal = Math.round((taxable + shipping + tax) * 100) / 100;
  const amountToFreeShipping = Math.max(0, Math.round((FREE_SHIPPING_THRESHOLD_USD - safeSubtotal) * 100) / 100);
  return {
    subtotal: safeSubtotal,
    discount: safeDiscount,
    shipping,
    tax,
    estimatedTotal,
    amountToFreeShipping,
    qualifiesForFreeShipping: safeSubtotal >= FREE_SHIPPING_THRESHOLD_USD,
  };
}
