import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Product } from '../data/products';
import { useAuth } from '../auth/auth-context';
import { errorMessage } from '../lib/error-message';
import { getProductsByIds, listProductCategories, searchProducts } from '../services/products-api';
import {
  getAccountShoppingData,
  mergeGuestShoppingData,
  saveAccountShoppingData,
} from '../services/shopping-sync-api';
import {
  addToCart,
  addRecentlyViewed,
  cartLineKey,
  changeCartQuantity,
  initialStoreData,
  normalizeCartVariants,
  normalizeStoreData,
  parseCartLineKey,
  saveSearch as saveSearchData,
  toggleComparison,
  toggleWishlist,
  type Cart,
  type SavedSearch,
  type StoreData,
} from './commerce';

const STORAGE_KEY = 'goodkind.store.v2';
const PRODUCT_CACHE_KEY = 'goodkind.catalog.v1';
const OWNER_KEY = 'goodkind.store.owner.v1';
const INITIAL_CATALOG_PAGE_SIZE = 24;
const MAX_CACHED_PRODUCTS = 80;

function isProduct(value: unknown): value is Product {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const product = value as Partial<Product>;
  return typeof product.id === 'string' &&
    typeof product.name === 'string' &&
    typeof product.category === 'string' &&
    typeof product.price === 'number' &&
    typeof product.image === 'string' &&
    typeof product.description === 'string' &&
    typeof product.materials === 'string' &&
    Array.isArray(product.colors) &&
    product.colors.every((color) => typeof color === 'string') &&
    (product.images === undefined ||
      (Array.isArray(product.images) && product.images.every((uri) => typeof uri === 'string'))) &&
    (product.variants === undefined ||
      (Array.isArray(product.variants) && product.variants.every((variant) =>
        variant !== null &&
        typeof variant === 'object' &&
        typeof variant.color === 'string' &&
        (variant.stockQuantity === null ||
          (typeof variant.stockQuantity === 'number' &&
            Number.isInteger(variant.stockQuantity) &&
            variant.stockQuantity >= 0)),
      )));
}

function mergeCatalog(current: Product[], incoming: Product[], pinnedIds: ReadonlySet<string> = new Set()): Product[] {
  const productsById = new Map(current.map((product) => [product.id, product]));
  incoming.forEach((product) => {
    const existing = productsById.get(product.id);
    productsById.set(
      product.id,
      existing
        ? {
            ...existing,
            ...product,
            averageRating: product.averageRating ?? existing.averageRating,
            reviewCount: product.reviewCount ?? existing.reviewCount,
            variants: product.variants ?? existing.variants,
            stockQuantity: product.stockQuantity ?? existing.stockQuantity,
          }
        : product,
    );
  });
  const allProducts = [...productsById.values()];
  const pinned = allProducts.filter((product) => pinnedIds.has(product.id));
  const remaining = allProducts.filter((product) => !pinnedIds.has(product.id));
  const remainingLimit = Math.max(0, MAX_CACHED_PRODUCTS - pinned.length);
  return [...pinned, ...(remainingLimit ? remaining.slice(-remainingLimit) : [])];
}

type StoreContextValue = StoreData & {
  products: Product[];
  categories: string[];
  hydrated: boolean;
  catalogLoading: boolean;
  catalogHasMore: boolean;
  catalogError: string | null;
  storageError: string | null;
  cartCount: number;
  cartTotal: number;
  addProduct: (productId: string, color?: string, quantity?: number) => void;
  changeQuantity: (productId: string, change: number) => void;
  removeProduct: (productId: string) => void;
  clearCart: () => void;
  toggleSaved: (productId: string) => void;
  toggleCompare: (productId: string) => void;
  recordViewed: (productId: string) => void;
  clearRecentlyViewed: () => void;
  saveSearch: (
    query: string,
    category: string,
    maxPrice?: number | null,
    onlyInStock?: boolean,
    sort?: SavedSearch['sort'],
    minRating?: number | null,
  ) => void;
  removeSavedSearch: (search: SavedSearch) => void;
  mergeProducts: (products: Product[]) => void;
  refreshCatalog: () => Promise<void>;
  clearCatalogError: () => void;
  clearStorageError: () => void;
  retryShoppingSync: () => Promise<void>;
  resetLocalData: () => Promise<void>;
};

type CatalogContextValue = {
  products: Product[];
  categories: string[];
  catalogLoading: boolean;
  catalogHasMore: boolean;
  catalogError: string | null;
  mergeProducts: (products: Product[]) => void;
  refreshCatalog: () => Promise<void>;
  clearCatalogError: () => void;
};

type CartContextValue = {
  cart: Cart;
  cartCount: number;
  cartTotal: number;
  addProduct: (productId: string, color?: string, quantity?: number) => void;
  changeQuantity: (productId: string, change: number) => void;
  removeProduct: (productId: string) => void;
  clearCart: () => void;
};

type WishlistContextValue = {
  wishlist: string[];
  comparison: string[];
  toggleSaved: (productId: string) => void;
  toggleCompare: (productId: string) => void;
};

const StoreContext = createContext<StoreContextValue | null>(null);
const CatalogContext = createContext<CatalogContextValue | null>(null);
const CartContext = createContext<CartContextValue | null>(null);
const WishlistContext = createContext<WishlistContextValue | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const { loading: authLoading, user } = useAuth();
  const userId = user?.id ?? null;
  const [data, setData] = useState<StoreData>(initialStoreData);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [savedProductsResolved, setSavedProductsResolved] = useState(false);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogHasMore, setCatalogHasMore] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [ownerId, setOwnerId] = useState<string | null>(null);
  const [ownerLoaded, setOwnerLoaded] = useState(false);
  const [accountSyncUserId, setAccountSyncUserId] = useState<string | null>(null);
  const [syncAttempt, setSyncAttempt] = useState(0);
  const accountSyncReady = Boolean(userId && accountSyncUserId === userId);
  const pinnedProductIds = useRef<ReadonlySet<string>>(new Set());
  const activeAccountId = useRef<string | null>(null);
  const dataRef = useRef(data);
  const productsRef = useRef(products);
  const lastCachedSignature = useRef('');

  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  useEffect(() => {
    productsRef.current = products;
  }, [products]);

  const mergeProducts = useCallback((incoming: Product[]) => {
    setProducts((current) => {
      const merged = mergeCatalog(current, incoming, pinnedProductIds.current);
      return merged.length === current.length &&
        merged.every((product, index) => product === current[index])
        ? current
        : merged;
    });
  }, []);

  const refreshCatalog = useCallback(async () => {
    setCatalogLoading(true);
    setCatalogError(null);
    try {
      const [page, nextCategories] = await Promise.all([
        searchProducts({ limit: INITIAL_CATALOG_PAGE_SIZE }),
        listProductCategories(),
      ]);
      setProducts((current) => mergeCatalog(
        page.products,
        current.filter((product) => pinnedProductIds.current.has(product.id)),
        pinnedProductIds.current,
      ));
      setCatalogHasMore(page.hasMore);
      setCategories(nextCategories);
    } catch (error) {
      setCatalogError(errorMessage(error, 'Could not refresh the product collection.'));
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    Promise.allSettled([
      AsyncStorage.getItem(STORAGE_KEY),
      AsyncStorage.getItem(PRODUCT_CACHE_KEY),
      AsyncStorage.getItem(OWNER_KEY),
    ])
      .then(async ([savedResult, cachedProductsResult, ownerResult]) => {
        if (!active) return;
        if (ownerResult.status === 'fulfilled' && ownerResult.value) {
          setOwnerId(ownerResult.value);
        } else if (ownerResult.status === 'rejected') {
          setStorageError('Could not restore the account linked to saved shopping data.');
        }
        setOwnerLoaded(true);
        let restoredData: StoreData | null = null;
        let invalidSavedData = false;
        if (savedResult.status === 'fulfilled' && savedResult.value) {
          try {
            const parsed: unknown = JSON.parse(savedResult.value);
            restoredData = normalizeStoreData(parsed);
            if (!restoredData) invalidSavedData = true;
          } catch {
            invalidSavedData = true;
          }
        } else if (savedResult.status === 'rejected') {
          setStorageError('Could not load saved cart data from this device.');
        }
        const cachedProducts = cachedProductsResult.status === 'fulfilled' && cachedProductsResult.value
          ? (() => {
            try {
              const parsed: unknown = JSON.parse(cachedProductsResult.value);
              return Array.isArray(parsed) && parsed.every(isProduct) ? parsed : [];
            } catch {
              return [];
            }
          })()
          : [];
        if (cachedProducts.length) {
          setProducts(cachedProducts);
          setCategories([...new Set(cachedProducts.map((product: Product) => product.category))].sort());
        }
        if (restoredData) setData(restoredData);
        else if (invalidSavedData) {
          setStorageError('Saved shopping data could not be read. Your cart starts empty.');
        }
        setHydrated(true);

        await refreshCatalog();
        if (!active) return;
        const productIds = restoredData
          ? [...new Set([
            ...Object.keys(restoredData.cart).map((key) => parseCartLineKey(key).productId),
            ...restoredData.wishlist,
            ...restoredData.recentlyViewed,
            ...restoredData.comparison,
          ])]
          : [];
        if (productIds.length) {
          try {
            const restoredProducts = await getProductsByIds(productIds);
            if (active) {
              setProducts((current) =>
                mergeCatalog(current, restoredProducts, pinnedProductIds.current));
              const availableIds = new Set(restoredProducts.map((product) => product.id));
              setData((current) => ({
                ...current,
                cart: normalizeCartVariants(current.cart, restoredProducts),
              }));
              if (productIds.some((productId) => !availableIds.has(productId))) {
                setData((current) => ({
                  ...current,
                  cart: Object.fromEntries(
                    Object.entries(normalizeCartVariants(current.cart, restoredProducts))
                      .filter(([key]) => availableIds.has(parseCartLineKey(key).productId)),
                  ),
                  wishlist: current.wishlist.filter((productId) => availableIds.has(productId)),
                  recentlyViewed: current.recentlyViewed.filter((productId) => availableIds.has(productId)),
                  comparison: current.comparison.filter((productId) => availableIds.has(productId)),
                }));
                setStorageError('Unavailable products were removed from your saved shopping data.');
              }
            }
          } catch (error) {
            if (active) setCatalogError(errorMessage(error, 'Some saved products could not be loaded.'));
          } finally {
            if (active) setSavedProductsResolved(true);
          }
        } else {
          setSavedProductsResolved(true);
        }
      });

    return () => {
      active = false;
    };
  }, [refreshCatalog]);

  useEffect(() => {
    pinnedProductIds.current = new Set([
      ...Object.keys(data.cart).map((key) => parseCartLineKey(key).productId),
      ...data.wishlist,
      ...data.recentlyViewed,
      ...data.comparison,
    ]);
  }, [data]);

  useEffect(() => {
    if (!hydrated || !savedProductsResolved || !ownerLoaded || authLoading) return;
    let active = true;
    if (!userId) {
      if (activeAccountId.current || ownerId) {
        activeAccountId.current = null;
        void Promise.resolve().then(() => {
          if (!active) return;
          setOwnerId(null);
          setData((current) => ({ ...current, cart: {}, wishlist: [] }));
        });
      }
      return () => {
        active = false;
      };
    }
    if (activeAccountId.current === userId) return;
    activeAccountId.current = userId;

    const currentData = dataRef.current;
    const guestData = ownerId === null
      ? currentData
      : ownerId === userId
        ? null
        : { ...currentData, cart: {}, wishlist: [] };
    const sync = guestData
      ? mergeGuestShoppingData(guestData.cart, guestData.wishlist)
      : getAccountShoppingData();
    sync.then((remoteData) => {
      if (!active) return;
      setData((current) => ({
        ...current,
        cart: remoteData.cart,
        wishlist: remoteData.wishlist,
      }));
      setOwnerId(userId);
      setAccountSyncUserId(userId);
      setStorageError(null);
    }).catch((error: unknown) => {
      if (!active) return;
      activeAccountId.current = null;
      setStorageError(`Shopping sync failed: ${errorMessage(error, 'Could not sync your cart and wishlist.')}`);
    });
    return () => {
      active = false;
    };
  }, [authLoading, hydrated, ownerId, ownerLoaded, savedProductsResolved, syncAttempt, userId]);

  useEffect(() => {
    if (!hydrated) return;
    AsyncStorage.setItem(OWNER_KEY, ownerId ?? '').catch(() => {
      setStorageError('Could not save the account linked to your shopping data.');
    });
  }, [hydrated, ownerId]);

  useEffect(() => {
    if (!userId || !accountSyncReady || ownerId !== userId) return;
    const timeout = setTimeout(() => {
      saveAccountShoppingData(data.cart, data.wishlist).catch((error: unknown) => {
        setStorageError(`Shopping sync failed: ${errorMessage(error, 'Could not sync your shopping data to your account.')}`);
      });
    }, 500);
    return () => clearTimeout(timeout);
  }, [accountSyncReady, data.cart, data.wishlist, ownerId, userId]);

  useEffect(() => {
    if (!hydrated) return;

    const accountChanged = Boolean(ownerId && (!userId || ownerId !== userId));
    const localData = accountChanged ? { ...data, cart: {}, wishlist: [] } : data;
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(localData)).catch(() => {
      setStorageError('Could not save your cart and wishlist on this device.');
    });
  }, [data, hydrated, ownerId, userId]);

  useEffect(() => {
    if (!products.length) return;
    const signature = products
      .map((product) => `${product.id}:${product.price}:${product.stockQuantity ?? ''}:${product.reviewCount ?? ''}`)
      .join('|');
    if (signature === lastCachedSignature.current) return;
    const timeout = setTimeout(() => {
      lastCachedSignature.current = signature;
      AsyncStorage.setItem(PRODUCT_CACHE_KEY, JSON.stringify(products)).catch(() => {
        setStorageError('Could not save the cached product collection on this device.');
      });
    }, 600);
    return () => clearTimeout(timeout);
  }, [products]);

  const addProduct = useCallback(
    (productId: string, color?: string, quantity = 1) => {
      const product = productsRef.current.find((item) => item.id === productId);
      if (!product) {
        setStorageError('That product is unavailable. Refresh the catalogue and try again.');
        return;
      }
      const safeQty = Number.isInteger(quantity) && quantity > 0 ? quantity : 1;
      const lineKey = cartLineKey(productId, color ?? product.colors[0] ?? 'Default');
      if ((dataRef.current.cart[lineKey] ?? 0) + safeQty > 50) {
        setStorageError('A single color is limited to 50 units per order.');
        return;
      }
      setData((current) => ({
        ...current,
        cart: addToCart(current.cart, productId, color ?? product.colors[0] ?? 'Default', safeQty),
      }));
    },
    [],
  );

  const changeQuantity = useCallback((productId: string, change: number) => {
    if (change > 0 && (dataRef.current.cart[productId] ?? 0) >= 50) {
      setStorageError('A single color is limited to 50 units per order.');
      return;
    }
    setData((current) => ({
      ...current,
      cart: changeCartQuantity(current.cart, productId, change),
    }));
  }, []);

  const removeProduct = useCallback((productId: string) => {
    setData((current) => {
      const cart: Cart = { ...current.cart };
      delete cart[productId];
      return { ...current, cart };
    });
  }, []);

  const clearCart = useCallback(() => {
    setData((current) => ({ ...current, cart: {} }));
  }, []);

  const retryShoppingSync = useCallback(async () => {
    if (!userId) return;
    setStorageError(null);
    if (ownerId === userId) {
      try {
        await saveAccountShoppingData(dataRef.current.cart, dataRef.current.wishlist);
      } catch (error) {
        setStorageError(`Shopping sync failed: ${errorMessage(error, 'Could not sync your shopping data to your account.')}`);
      }
      return;
    }
    activeAccountId.current = null;
    setSyncAttempt((attempt) => attempt + 1);
  }, [ownerId, userId]);

  const toggleSaved = useCallback(
    (productId: string) => {
      if (!productsRef.current.some((product) => product.id === productId)) {
        setStorageError('That product is unavailable. Refresh the catalogue and try again.');
        return;
      }
      setData((current) => ({
        ...current,
        wishlist: toggleWishlist(current.wishlist, productId),
      }));
    },
    [],
  );

  const recordViewed = useCallback((productId: string) => {
    if (!productsRef.current.some((product) => product.id === productId)) return;
    setData((current) => ({
      ...current,
      recentlyViewed: addRecentlyViewed(current.recentlyViewed, productId),
    }));
  }, []);

  const clearRecentlyViewed = useCallback(() => {
    setData((current) => (current.recentlyViewed.length ? { ...current, recentlyViewed: [] } : current));
  }, []);

  const toggleCompare = useCallback((productId: string) => {
    if (!productsRef.current.some((product) => product.id === productId)) {
      setStorageError('That product is unavailable. Refresh the catalogue and try again.');
      return;
    }
    const isSelected = dataRef.current.comparison.includes(productId);
    if (!isSelected && dataRef.current.comparison.length >= 3) {
      setStorageError('Compare up to three products at a time.');
      return;
    }
    setData((current) => ({
      ...current,
      comparison: toggleComparison(current.comparison, productId),
    }));
  }, []);

  const saveSearch = useCallback((
    query: string,
    category: string,
    maxPrice?: number | null,
    onlyInStock?: boolean,
    sort?: SavedSearch['sort'],
    minRating?: number | null,
  ) => {
    setData((current) => ({
      ...current,
      savedSearches: saveSearchData(
        current.savedSearches,
        query,
        category,
        maxPrice,
        onlyInStock,
        sort,
        minRating,
      ),
    }));
  }, []);

  const removeSavedSearch = useCallback((search: SavedSearch) => {
    setData((current) => ({
      ...current,
      savedSearches: current.savedSearches.filter(
        (saved) => saved.query !== search.query ||
          saved.category !== search.category ||
          saved.maxPrice !== search.maxPrice ||
          saved.onlyInStock !== search.onlyInStock ||
          saved.minRating !== search.minRating ||
          saved.sort !== search.sort,
      ),
    }));
  }, []);

  const resetLocalData = useCallback(async () => {
    await AsyncStorage.removeItem(STORAGE_KEY);
    setData({ ...initialStoreData, cart: {}, wishlist: [] });
    setStorageError(null);
  }, []);

  const accountChanged = Boolean(ownerId && (!userId || ownerId !== userId));
  const visibleData = useMemo(
    () => (accountChanged ? { ...data, cart: {}, wishlist: [] } : data),
    [accountChanged, data],
  );
  const productsById = useMemo(
    () => new Map(products.map((product) => [product.id, product])),
    [products],
  );
  const cartCount = useMemo(
    () => Object.values(visibleData.cart).reduce((total, count) => total + count, 0),
    [visibleData.cart],
  );
  const cartTotal = useMemo(
    () => Object.entries(visibleData.cart).reduce((total, [key, quantity]) => {
      const { productId } = parseCartLineKey(key);
      const product = productsById.get(productId);
      return total + (product ? product.price * quantity : 0);
    }, 0),
    [productsById, visibleData.cart],
  );

  const clearCatalogError = useCallback(() => setCatalogError(null), []);
  const clearStorageError = useCallback(() => setStorageError(null), []);

  const catalogValue = useMemo<CatalogContextValue>(
    () => ({
      products,
      categories,
      catalogLoading,
      catalogHasMore,
      catalogError,
      mergeProducts,
      refreshCatalog,
      clearCatalogError,
    }),
    [products, categories, catalogLoading, catalogHasMore, catalogError, mergeProducts, refreshCatalog, clearCatalogError],
  );

  const cartValue = useMemo<CartContextValue>(
    () => ({
      cart: visibleData.cart,
      cartCount,
      cartTotal,
      addProduct,
      changeQuantity,
      removeProduct,
      clearCart,
    }),
    [visibleData.cart, cartCount, cartTotal, addProduct, changeQuantity, removeProduct, clearCart],
  );

  const wishlistValue = useMemo<WishlistContextValue>(
    () => ({
      wishlist: visibleData.wishlist,
      comparison: visibleData.comparison,
      toggleSaved,
      toggleCompare,
    }),
    [visibleData.wishlist, visibleData.comparison, toggleSaved, toggleCompare],
  );

  const value = useMemo<StoreContextValue>(
    () => ({
      ...visibleData,
      products,
      categories,
      hydrated,
      catalogLoading,
      catalogHasMore,
      catalogError,
      storageError,
      cartCount,
      cartTotal,
      addProduct,
      changeQuantity,
      removeProduct,
      clearCart,
      toggleSaved,
      toggleCompare,
      recordViewed,
      clearRecentlyViewed,
      saveSearch,
      removeSavedSearch,
      mergeProducts,
      refreshCatalog,
      clearCatalogError,
      clearStorageError,
      retryShoppingSync,
      resetLocalData,
    }),
    [
      visibleData,
      products,
      categories,
      hydrated,
      catalogLoading,
      catalogHasMore,
      catalogError,
      storageError,
      cartCount,
      cartTotal,
      addProduct,
      changeQuantity,
      removeProduct,
      clearCart,
      toggleSaved,
      toggleCompare,
      recordViewed,
      clearRecentlyViewed,
      saveSearch,
      removeSavedSearch,
      mergeProducts,
      refreshCatalog,
      clearCatalogError,
      clearStorageError,
      retryShoppingSync,
      resetLocalData,
    ],
  );

  return (
    <CatalogContext.Provider value={catalogValue}>
      <CartContext.Provider value={cartValue}>
        <WishlistContext.Provider value={wishlistValue}>
          <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
        </WishlistContext.Provider>
      </CartContext.Provider>
    </CatalogContext.Provider>
  );
}

export function useStore() {
  const context = useContext(StoreContext);
  if (!context) throw new Error('useStore must be used within StoreProvider.');
  return context;
}

export function useCatalog() {
  const context = useContext(CatalogContext);
  if (!context) throw new Error('useCatalog must be used within StoreProvider.');
  return context;
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error('useCart must be used within StoreProvider.');
  return context;
}

export function useWishlist() {
  const context = useContext(WishlistContext);
  if (!context) throw new Error('useWishlist must be used within StoreProvider.');
  return context;
}
