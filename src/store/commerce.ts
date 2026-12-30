export type Cart = Record<string, number>;
export type CartLine = { productId: string; color: string | null };

const CART_LINE_PREFIX = 'v1|';

export function cartLineKey(productId: string, color: string): string {
  return `${CART_LINE_PREFIX}${encodeURIComponent(productId)}|${encodeURIComponent(color)}`;
}

export function parseCartLineKey(key: string): CartLine {
  if (!key.startsWith(CART_LINE_PREFIX)) return { productId: key, color: null };
  const [encodedProductId, encodedColor, ...rest] = key.slice(CART_LINE_PREFIX.length).split('|');
  if (!encodedProductId || !encodedColor || rest.length) return { productId: key, color: null };
  try {
    return {
      productId: decodeURIComponent(encodedProductId),
      color: decodeURIComponent(encodedColor),
    };
  } catch {
    return { productId: key, color: null };
  }
}

export function normalizeCartVariants(
  cart: Cart,
  products: { id: string; colors: string[] }[],
): Cart {
  const productById = new Map(products.map((product) => [product.id, product]));
  const nextCart: Cart = {};
  for (const [key, quantity] of Object.entries(cart)) {
    const line = parseCartLineKey(key);
    if (line.color) {
      nextCart[key] = Math.min(50, (nextCart[key] ?? 0) + quantity);
      continue;
    }
    const product = productById.get(line.productId);
    if (!product) {
      nextCart[key] = Math.min(50, (nextCart[key] ?? 0) + quantity);
      continue;
    }
    const color = product.colors[0] ?? 'Default';
    const variantKey = cartLineKey(product.id, color);
    nextCart[variantKey] = Math.min(50, (nextCart[variantKey] ?? 0) + quantity);
  }
  return nextCart;
}

export function mergeShoppingData(
  local: Pick<StoreData, 'cart' | 'wishlist'>,
  remote: Pick<StoreData, 'cart' | 'wishlist'>,
): Pick<StoreData, 'cart' | 'wishlist'> {
  const cart = { ...remote.cart };
  for (const [key, quantity] of Object.entries(local.cart)) {
    cart[key] = Math.min(50, (cart[key] ?? 0) + quantity);
  }
  return {
    cart,
    wishlist: [...new Set([...remote.wishlist, ...local.wishlist])],
  };
}

export type SavedSearch = {
  query: string;
  category: string;
  maxPrice: number | null;
  onlyInStock: boolean;
  minRating: number | null;
  sort: 'featured' | 'price-low' | 'price-high' | 'rating-high';
};

export type Address = {
  fullName: string;
  email: string;
  phone: string;
  street: string;
  city: string;
  region: string;
  postalCode: string;
};

export type SavedAddress = Address & {
  id: string;
  label: string;
  isDefault: boolean;
};

export type OrderRequest = {
  id: string;
  orderId: string;
  type: 'cancellation' | 'return';
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  adminNote: string | null;
  createdAt: string;
};

export type OrderStatusEvent = {
  id: string;
  status: Order['status'];
  note: string | null;
  createdAt: string;
};

export type Order = {
  id: string;
  createdAt: string;
  items: { productId: string; name: string; color: string | null; price: number; quantity: number }[];
  subtotal: number;
  discountAmount: number;
  pointsRedeemed: number;
  shippingAmount?: number;
  taxAmount?: number;
  promoCode?: string | null;
  promoDiscountAmount?: number;
  carrierName?: string | null;
  trackingNumber?: string | null;
  trackingUrl?: string | null;
  address: Address;
  deliveredAt: string | null;
  status: 'Confirmed' | 'Preparing' | 'On the way' | 'Delivered' | 'Cancelled';
  requests?: OrderRequest[];
  statusEvents?: OrderStatusEvent[];
};

export type StoreData = {
  cart: Cart;
  wishlist: string[];
  recentlyViewed: string[];
  savedSearches: SavedSearch[];
  comparison: string[];
};

export const emptyAddress: Address = {
  fullName: '',
  email: '',
  phone: '',
  street: '',
  city: '',
  region: '',
  postalCode: '',
};

export const initialStoreData: StoreData = {
  cart: {},
  wishlist: [],
  recentlyViewed: [],
  savedSearches: [],
  comparison: [],
};

export function normalizeStoreData(value: unknown): StoreData | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const candidate = value as Partial<StoreData>;
  if (
    !candidate.cart ||
    typeof candidate.cart !== 'object' ||
    Array.isArray(candidate.cart) ||
    !Array.isArray(candidate.wishlist)
  ) {
    return null;
  }

  const cartIsValid = Object.values(candidate.cart).every(
    (quantity) => typeof quantity === 'number' && Number.isInteger(quantity) && quantity > 0,
  );
  const wishlistIsValid = candidate.wishlist.every((id) => typeof id === 'string');
  const recentlyViewed = candidate.recentlyViewed ?? [];
  const savedSearches = candidate.savedSearches ?? [];
  const comparison = candidate.comparison ?? [];
  const recentIsValid = Array.isArray(recentlyViewed) &&
    recentlyViewed.every((id) => typeof id === 'string');
  const searchesAreValid = Array.isArray(savedSearches) &&
    savedSearches.every((search) =>
      search !== null &&
      typeof search === 'object' &&
      typeof search.query === 'string' &&
      typeof search.category === 'string' &&
      (search.maxPrice === undefined || search.maxPrice === null ||
        (typeof search.maxPrice === 'number' && Number.isFinite(search.maxPrice) && search.maxPrice >= 0)) &&
      (search.minRating === undefined || search.minRating === null ||
        (typeof search.minRating === 'number' && Number.isFinite(search.minRating) &&
          search.minRating >= 0 && search.minRating <= 5)) &&
      (search.onlyInStock === undefined || typeof search.onlyInStock === 'boolean') &&
      (search.sort === undefined || search.sort === 'featured' ||
        search.sort === 'price-low' || search.sort === 'price-high' ||
        search.sort === 'rating-high'),
    );
  const comparisonIsValid = Array.isArray(comparison) &&
    comparison.every((id) => typeof id === 'string');

  if (!cartIsValid || !wishlistIsValid || !recentIsValid || !searchesAreValid ||
    !comparisonIsValid) return null;

  return {
    cart: candidate.cart,
    wishlist: candidate.wishlist,
    recentlyViewed: recentlyViewed.slice(0, 8),
    savedSearches: savedSearches.slice(0, 10).map((search) => ({
      query: search.query,
      category: search.category,
      maxPrice: search.maxPrice ?? null,
      onlyInStock: search.onlyInStock ?? false,
      minRating: search.minRating ?? null,
      sort: search.sort ?? 'featured',
    })),
    comparison: [...new Set(comparison)].slice(0, 3),
  };
}

export function isStoreData(value: unknown): value is StoreData {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const candidate = value as Partial<StoreData>;
  return Array.isArray(candidate.recentlyViewed) &&
    Array.isArray(candidate.savedSearches) &&
    Array.isArray(candidate.comparison) &&
    normalizeStoreData(value) !== null;
}

export function addRecentlyViewed(recentlyViewed: string[], productId: string): string[] {
  return [productId, ...recentlyViewed.filter((id) => id !== productId)].slice(0, 8);
}

export function saveSearch(
  savedSearches: SavedSearch[],
  query: string,
  category: string,
  maxPrice: number | null = null,
  onlyInStock = false,
  sort: SavedSearch['sort'] = 'featured',
  minRating: number | null = null,
): SavedSearch[] {
  const nextSearch = { query: query.trim(), category, maxPrice, onlyInStock, minRating, sort };
  const remaining = savedSearches.filter(
    (search) => search.query.toLowerCase() !== nextSearch.query.toLowerCase() ||
      search.category !== nextSearch.category ||
      search.maxPrice !== nextSearch.maxPrice ||
      search.onlyInStock !== nextSearch.onlyInStock ||
      search.minRating !== nextSearch.minRating ||
      search.sort !== nextSearch.sort,
  );
  return [nextSearch, ...remaining].slice(0, 10);
}

export function addToCart(
  cart: Cart,
  productId: string,
  color = 'Default',
  quantity = 1,
): Cart {
  const safeQty = Number.isInteger(quantity) && quantity > 0 ? quantity : 1;
  const key = cartLineKey(productId, color);
  return { ...cart, [key]: Math.min(50, (cart[key] ?? 0) + safeQty) };
}

export function changeCartQuantity(cart: Cart, productId: string, change: number): Cart {
  const quantity = Math.min(50, (cart[productId] ?? 0) + change);
  const nextCart = { ...cart };

  if (quantity > 0) nextCart[productId] = quantity;
  else delete nextCart[productId];
  return nextCart;
}

export function toggleWishlist(wishlist: string[], productId: string): string[] {
  return wishlist.includes(productId)
    ? wishlist.filter((id) => id !== productId)
    : [...wishlist, productId];
}

export function toggleComparison(comparison: string[], productId: string): string[] {
  return comparison.includes(productId)
    ? comparison.filter((id) => id !== productId)
    : comparison.length < 3
      ? [...comparison, productId]
      : comparison;
}

