import type { Product } from '../data/products';
import { createAsyncCache } from '../lib/async-cache';
import { measurePerformance } from '../lib/performance-monitor';
import { requireSupabase } from '../lib/supabase';

function asProduct(product: {
  id: string;
  name: string;
  category: string;
  price: number;
  badge: string | null;
  image: string;
  images: string[];
  description: string;
  materials: string;
  colors: string[];
  maker: string | null;
  origin: string | null;
  care: string | null;
  dimensions: string | null;
  impact_claim: string | null;
  impact_evidence_url: string | null;
  delivery_summary: string | null;
  returns_summary: string | null;
  stock_quantity: number | null;
  average_rating?: number;
  review_count?: number;
}): Product {
  return {
    id: product.id,
    name: product.name,
    category: product.category,
    price: Number(product.price),
    badge: product.badge ?? undefined,
    image: product.image,
    images: product.images,
    ...(product.average_rating !== undefined
      ? { averageRating: Number(product.average_rating), reviewCount: product.review_count ?? 0 }
      : {}),
    description: product.description,
    materials: product.materials,
    colors: product.colors,
    maker: product.maker,
    origin: product.origin,
    care: product.care,
    dimensions: product.dimensions,
    impactClaim: product.impact_claim,
    impactEvidenceUrl: product.impact_evidence_url,
    deliverySummary: product.delivery_summary,
    returnsSummary: product.returns_summary,
    stockQuantity: product.stock_quantity,
  };
}

const productColumns =
  'id, name, category, price, badge, image, images, description, materials, colors, maker, origin, care, dimensions, impact_claim, impact_evidence_url, delivery_summary, returns_summary, stock_quantity';

export type ProductSort = 'featured' | 'price-low' | 'price-high' | 'rating-high';

export type ProductSearch = {
  query?: string;
  category?: string;
  maxPrice?: number | null;
  onlyInStock?: boolean;
  minRating?: number | null;
  sort?: ProductSort;
  offset?: number;
  limit?: number;
};

export type ProductPage = { products: Product[]; hasMore: boolean };
export type VariantInventory = { productId: string; color: string; stockQuantity: number | null };

const productSearchCache = createAsyncCache<ProductPage>(30_000, 64);
const productCategoryCache = createAsyncCache<string[]>(300_000, 1);
const productDetailCache = createAsyncCache<Product | null>(60_000, 80);

export function clearProductCaches(): void {
  productSearchCache.clear();
  productCategoryCache.clear();
  productDetailCache.clear();
}

export function invalidateProductCache(productId: string): void {
  productDetailCache.delete(productId);
  productSearchCache.clear();
}

function searchCacheKey(search: ProductSearch = {}) {
  const limit = Math.min(Math.max(search.limit ?? 24, 1), 48);
  const options = {
    query: search.query?.trim() ?? '',
    category: search.category && search.category !== 'All' ? search.category : null,
    maxPrice: search.maxPrice ?? null,
    onlyInStock: search.onlyInStock ?? false,
    minRating: search.minRating ?? null,
    sort: search.sort ?? 'featured',
    offset: Math.max(search.offset ?? 0, 0),
    limit,
  };
  return { options, limit, cacheKey: JSON.stringify(options) };
}

export function peekCachedProducts(search: ProductSearch = {}): ProductPage | undefined {
  return productSearchCache.peek(searchCacheKey(search).cacheKey);
}

export async function searchProducts(search: ProductSearch = {}): Promise<ProductPage> {
  const { options, limit, cacheKey } = searchCacheKey(search);
  const minRating = options.minRating;
  if (minRating !== null && (!Number.isFinite(minRating) || minRating < 0 || minRating > 5)) {
    throw new Error('Minimum product rating must be between 0 and 5.');
  }

  return productSearchCache.get(cacheKey, () =>
    measurePerformance('products.search', async () => {
      const { data, error } = await requireSupabase().rpc('search_products', {
        p_query: options.query,
        p_category: options.category,
        p_max_price: options.maxPrice,
        p_only_in_stock: options.onlyInStock,
        p_min_rating: options.minRating,
        p_sort: options.sort,
        p_offset: options.offset,
        p_limit: limit + 1,
      });
      if (error) throw error;
      const rows = data.slice(0, limit);
      return { products: rows.map(asProduct), hasMore: data.length > limit };
    }),
  );
}

export async function listProductCategories(): Promise<string[]> {
  return productCategoryCache.get('categories', () =>
    measurePerformance('products.categories', async () => {
      const { data, error } = await requireSupabase().rpc('list_product_categories');
      if (error) throw error;
      return data;
    }),
  );
}

export async function listProducts(): Promise<Product[]> {
  const pageSize = 48;
  const maxProducts = 500;
  const allProducts: Product[] = [];
  let offset = 0;
  while (allProducts.length < maxProducts) {
    const page = await searchProducts({ limit: pageSize, offset });
    allProducts.push(...page.products);
    if (!page.hasMore || page.products.length === 0) break;
    offset += page.products.length;
  }
  return allProducts;
}

function resolveVariantStock(
  baseStock: number | null,
  variants: { stockQuantity: number | null }[],
): number | null {
  if (variants.length > 0 && variants.every((variant) => variant.stockQuantity !== null)) {
    return variants.reduce((sum, variant) => sum + (variant.stockQuantity ?? 0), 0);
  }
  return baseStock;
}

export async function getProductsByIds(productIds: string[]): Promise<Product[]> {
  if (!productIds.length) return [];
  return measurePerformance('products.byIds', async () => {
    const client = requireSupabase();
    const [{ data, error }, { data: variantRows, error: variantError }] = await Promise.all([
      client
        .from('products')
        .select(productColumns)
        .eq('active', true)
        .in('id', productIds),
      client
        .from('product_variants')
        .select('product_id, color, stock_quantity')
        .in('product_id', productIds)
        .eq('active', true)
        .order('color'),
    ]);
    if (error) throw error;
    const variantsByProduct = new Map<string, { color: string; stockQuantity: number | null }[]>();
    if (!variantError && variantRows) {
      for (const variant of variantRows) {
        const list = variantsByProduct.get(variant.product_id) ?? [];
        list.push({ color: variant.color, stockQuantity: variant.stock_quantity });
        variantsByProduct.set(variant.product_id, list);
      }
    }
    return data.map((row) => {
      const variants = variantsByProduct.get(row.id) ?? [];
      return {
        ...asProduct(row),
        ...(variants.length ? { variants } : {}),
        stockQuantity: resolveVariantStock(row.stock_quantity, variants),
      };
    });
  });
}

export async function getProduct(productId: string): Promise<Product | null> {
  return productDetailCache.get(productId, () =>
    measurePerformance('products.detail', async () => {
      const client = requireSupabase();
      const { data, error } = await client
        .from('products')
        .select(productColumns)
        .eq('id', productId)
        .eq('active', true)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const { data: variantRows, error: variantError } = await client
        .from('product_variants')
        .select('color, stock_quantity, image_url')
        .eq('product_id', productId)
        .eq('active', true)
        .order('color');
      if (variantError) {
        // Fallback when optional image_url column migration hasn't been applied yet.
        const fallback = await client
          .from('product_variants')
          .select('color, stock_quantity')
          .eq('product_id', productId)
          .eq('active', true)
          .order('color');
        if (fallback.error) throw fallback.error;
        const variants = fallback.data.map((variant) => ({
          color: variant.color,
          stockQuantity: variant.stock_quantity,
        }));
        return {
          ...asProduct(data),
          stockQuantity: resolveVariantStock(data.stock_quantity, variants),
          variants,
        };
      }
      const variants = variantRows.map((variant) => ({
        color: variant.color,
        stockQuantity: variant.stock_quantity,
        imageUrl: variant.image_url,
      }));
      return {
        ...asProduct(data),
        stockQuantity: resolveVariantStock(data.stock_quantity, variants),
        variants,
      };
    }),
  );
}

export async function createProduct(product: Product): Promise<Product> {
  const { data, error } = await requireSupabase()
    .from('products')
    .insert({
      id: product.id,
      name: product.name,
      category: product.category,
      price: product.price,
      badge: product.badge ?? null,
      image: product.image,
      images: product.images ?? [],
      description: product.description,
      materials: product.materials,
      colors: product.colors,
      maker: product.maker ?? null,
      origin: product.origin ?? null,
      care: product.care ?? null,
      dimensions: product.dimensions ?? null,
      impact_claim: product.impactClaim ?? null,
      impact_evidence_url: product.impactEvidenceUrl ?? null,
      delivery_summary: product.deliverySummary ?? null,
      returns_summary: product.returnsSummary ?? null,
      stock_quantity: product.stockQuantity ?? null,
      active: true,
    })
    .select(productColumns)
    .single();
  if (error) throw error;
  clearProductCaches();
  return asProduct(data);
}

export async function updateProduct(productId: string, changes: Partial<Product>): Promise<Product> {
  const client = requireSupabase();
  const { data: previous, error: previousError } = await client
    .from('products')
    .select('price, stock_quantity')
    .eq('id', productId)
    .single();
  if (previousError) throw previousError;

  const { data, error } = await client
    .from('products')
    .update({
      ...(changes.name !== undefined ? { name: changes.name } : {}),
      ...(changes.category !== undefined ? { category: changes.category } : {}),
      ...(changes.price !== undefined ? { price: changes.price } : {}),
      ...(changes.badge !== undefined ? { badge: changes.badge ?? null } : {}),
      ...(changes.image !== undefined ? { image: changes.image } : {}),
      ...(changes.images !== undefined ? { images: changes.images } : {}),
      ...(changes.description !== undefined ? { description: changes.description } : {}),
      ...(changes.materials !== undefined ? { materials: changes.materials } : {}),
      ...(changes.colors !== undefined ? { colors: changes.colors } : {}),
      ...(changes.maker !== undefined ? { maker: changes.maker } : {}),
      ...(changes.origin !== undefined ? { origin: changes.origin } : {}),
      ...(changes.care !== undefined ? { care: changes.care } : {}),
      ...(changes.dimensions !== undefined ? { dimensions: changes.dimensions } : {}),
      ...(changes.impactClaim !== undefined ? { impact_claim: changes.impactClaim } : {}),
      ...(changes.impactEvidenceUrl !== undefined ? { impact_evidence_url: changes.impactEvidenceUrl } : {}),
      ...(changes.deliverySummary !== undefined ? { delivery_summary: changes.deliverySummary } : {}),
      ...(changes.returnsSummary !== undefined ? { returns_summary: changes.returnsSummary } : {}),
      ...(changes.stockQuantity !== undefined ? { stock_quantity: changes.stockQuantity } : {}),
    })
    .eq('id', productId)
    .select(productColumns)
    .single();
  if (error) throw error;
  const updatedProduct = asProduct(data);
  invalidateProductCache(productId);
  const priceChanged = changes.price !== undefined && Number(previous.price) !== updatedProduct.price;
  const stockChanged = changes.stockQuantity !== undefined &&
    previous.stock_quantity !== updatedProduct.stockQuantity;

  if (priceChanged || stockChanged) {
    const { error: alertError } = await client.functions.invoke('dispatch-product-alerts', {
      body: {
        productId,
        previousPrice: Number(previous.price),
        previousStock: previous.stock_quantity,
      },
    });
    if (alertError) {
      throw new Error(`Product was updated, but its alerts could not be sent: ${alertError.message}`);
    }
  }

  return updatedProduct;
}

export async function archiveProduct(productId: string): Promise<void> {
  const { error } = await requireSupabase()
    .from('products')
    .update({ active: false })
    .eq('id', productId)
    .select('id')
    .single();
  if (error) throw error;
  clearProductCaches();
}

export async function setProductVariantInventory(
  productId: string,
  variants: { color: string; stockQuantity: number }[],
): Promise<void> {
  const client = requireSupabase();
  const [{ data: previousVariants, error: variantsError }, { data: product, error: productError }] =
    await Promise.all([
      client.from('product_variants').select('stock_quantity').eq('product_id', productId).eq('active', true),
      client.from('products').select('price, stock_quantity').eq('id', productId).single(),
    ]);
  if (variantsError) throw variantsError;
  if (productError) throw productError;
  const previousStock = previousVariants.length > 0 &&
    previousVariants.every((variant) => variant.stock_quantity !== null)
    ? previousVariants.reduce((total, variant) => total + (variant.stock_quantity ?? 0), 0)
    : product.stock_quantity;
  const nextStock = variants.reduce((total, variant) => total + variant.stockQuantity, 0);

  const { error } = await client.rpc('set_variant_inventory', {
    p_product_id: productId,
    p_variants: variants.map((variant) => ({
      color: variant.color,
      stock_quantity: variant.stockQuantity,
    })),
  });
  if (error) throw error;
  invalidateProductCache(productId);
  if (previousStock !== nextStock) {
    const { error: alertError } = await client.functions.invoke('dispatch-product-alerts', {
      body: {
        productId,
        previousPrice: Number(product.price),
        previousStock,
      },
    });
    if (alertError) {
      throw new Error(`Inventory was saved, but restock alerts could not be dispatched: ${alertError.message}`);
    }
  }
}

export async function listVariantInventory(productIds?: string[]): Promise<VariantInventory[]> {
  if (productIds && !productIds.length) return [];
  let query = requireSupabase()
    .from('product_variants')
    .select('product_id, color, stock_quantity')
    .eq('active', true);
  if (productIds?.length) {
    query = query.in('product_id', productIds);
  }
  const { data, error } = await query
    .order('product_id')
    .order('color');
  if (error) throw error;
  return data.map((variant) => ({
    productId: variant.product_id,
    color: variant.color,
    stockQuantity: variant.stock_quantity,
  }));
}
