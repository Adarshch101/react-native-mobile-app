export type Product = {
  id: string;
  name: string;
  category: string;
  price: number;
  badge?: string;
  image: string;
  description: string;
  materials: string;
  colors: string[];
  images?: string[];
  averageRating?: number;
  reviewCount?: number;
  maker?: string | null;
  origin?: string | null;
  care?: string | null;
  dimensions?: string | null;
  impactClaim?: string | null;
  impactEvidenceUrl?: string | null;
  deliverySummary?: string | null;
  returnsSummary?: string | null;
  stockQuantity?: number | null;
  variants?: ProductVariant[];
};

export type ProductVariant = {
  color: string;
  stockQuantity: number | null;
  imageUrl?: string | null;
};

export const products: Product[] = [
  {
    id: 'everyday-tote',
    name: 'The Everyday Tote',
    category: 'Bags',
    price: 48,
    badge: 'Bestseller',
    image:
      'https://images.unsplash.com/photo-1590874103328-eac38a683ce7?auto=format&fit=crop&w=900&q=85',
    description:
      'Your everything bag, made for market mornings, long weekends, and all the little in-betweens.',
    materials: 'Recycled cotton canvas, responsibly made',
    colors: ['Natural', 'Olive', 'Terracotta'],
  },
  {
    id: 'form-ceramic-set',
    name: 'Form Ceramic Set',
    category: 'Home',
    price: 64,
    badge: 'New',
    image:
      'https://images.unsplash.com/photo-1490312278390-ab64016e0aa9?auto=format&fit=crop&w=900&q=85',
    description:
      'A hand-finished set that makes even a regular Tuesday dinner feel like an occasion.',
    materials: 'Hand-finished stoneware, food-safe glaze',
    colors: ['Chalk', 'Moss', 'Sand'],
  },
  {
    id: 'sunday-knit-throw',
    name: 'Sunday Knit Throw',
    category: 'Home',
    price: 86,
    image:
      'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=900&q=85',
    description:
      'A soft, breathable throw for slow mornings, open windows, and one-more-chapter evenings.',
    materials: '100% organic cotton, low-impact dyes',
    colors: ['Oat', 'Sage', 'Clay'],
  },
  {
    id: 'solstice-glass-bottle',
    name: 'Solstice Glass Bottle',
    category: 'Everyday',
    price: 32,
    image:
      'https://images.unsplash.com/photo-1602143407151-7111542de6e8?auto=format&fit=crop&w=900&q=85',
    description:
      'Keep a little refreshment close by with a sturdy reusable bottle that feels good to hold.',
    materials: 'Recycled glass, stainless steel lid',
    colors: ['Clear', 'Amber', 'Sea'],
  },
  {
    id: 'clay-catchall',
    name: 'The Little Catchall',
    category: 'Home',
    price: 28,
    badge: 'Small batch',
    image:
      'https://images.unsplash.com/photo-1578749556568-bc2c40e68b61?auto=format&fit=crop&w=900&q=85',
    description:
      'A small landing spot for keys, rings, and all the little things that need a home.',
    materials: 'Hand-shaped stoneware',
    colors: ['Cream', 'Rust', 'Moss'],
  },
  {
    id: 'weekend-pouch',
    name: 'Weekend Pouch',
    category: 'Bags',
    price: 36,
    image:
      'https://images.unsplash.com/photo-1606760227091-3dd870d97f1d?auto=format&fit=crop&w=900&q=85',
    description:
      'A thoughtfully sized zip pouch for the small essentials you like to keep together.',
    materials: 'Recycled cotton, nickel-free hardware',
    colors: ['Natural', 'Olive', 'Ink'],
  },
  {
    id: 'daily-journal',
    name: 'A Good Day Journal',
    category: 'Everyday',
    price: 24,
    image:
      'https://images.unsplash.com/photo-1531346878377-a5be20888e57?auto=format&fit=crop&w=900&q=85',
    description:
      'An easy, open-page journal for plans, lists, and the thoughts worth keeping.',
    materials: 'Recycled paper, linen-texture cover',
    colors: ['Butter', 'Forest', 'Terracotta'],
  },
  {
    id: 'soft-light-candle',
    name: 'Soft Light Candle',
    category: 'Home',
    price: 38,
    badge: 'Bestseller',
    image:
      'https://images.unsplash.com/photo-1603006905003-be475563bc59?auto=format&fit=crop&w=900&q=85',
    description:
      'A gentle, plant-based candle with notes of cedar, warm fig, and a little quiet.',
    materials: 'Coconut-soy wax, cotton wick, reusable vessel',
    colors: ['Cedar & Fig', 'Citrus Leaf', 'Quiet Morning'],
  },
];

export const categories = ['All', 'Home', 'Bags', 'Everyday'];

export function findProduct(id: string | undefined) {
  return products.find((product) => product.id === id);
}

export function filterProducts(
  query: string,
  category: string,
  sort: 'featured' | 'price-low' | 'price-high' | 'rating-high',
  catalog: Product[] = products,
  maxPrice: number | null = null,
  onlyInStock = false,
  minRating: number | null = null,
) {
  const normalizedQuery = query.trim().toLowerCase();
  const filtered = catalog.filter((product) => {
    const matchesCategory = category === 'All' || product.category === category;
    const matchesPrice = maxPrice === null || product.price <= maxPrice;
    const matchesAvailability = !onlyInStock ||
      (product.stockQuantity !== null &&
        product.stockQuantity !== undefined &&
        product.stockQuantity > 0);
    const matchesRating = minRating === null || (product.averageRating ?? 0) >= minRating;
    const matchesQuery =
      normalizedQuery.length === 0 ||
      `${product.name} ${product.category} ${product.description}`
        .toLowerCase()
        .includes(normalizedQuery);

    return matchesCategory && matchesQuery && matchesPrice && matchesAvailability && matchesRating;
  });

  if (sort === 'price-low') {
    return filtered.sort((a, b) => a.price - b.price);
  }
  if (sort === 'price-high') {
    return filtered.sort((a, b) => b.price - a.price);
  }
  if (sort === 'rating-high') {
    return filtered.sort((a, b) =>
      (b.averageRating ?? 0) - (a.averageRating ?? 0) ||
      (b.reviewCount ?? 0) - (a.reviewCount ?? 0),
    );
  }
  return filtered;
}

export function recommendProducts(
  catalog: Product[],
  signals: { viewedIds: string[]; wishlistIds: string[]; purchasedIds: string[] },
  limit = 4,
): Product[] {
  const productById = new Map(catalog.map((product) => [product.id, product]));
  const categoryScores = new Map<string, number>();
  const excludedIds = new Set([
    ...signals.viewedIds,
    ...signals.wishlistIds,
    ...signals.purchasedIds,
  ]);
  const signalPrices: number[] = [];
  const addSignal = (ids: string[], weight: number) => {
    ids.forEach((id) => {
      const product = productById.get(id);
      if (product) {
        categoryScores.set(
          product.category,
          (categoryScores.get(product.category) ?? 0) + weight,
        );
        signalPrices.push(product.price);
      }
    });
  };
  addSignal(signals.viewedIds, 1);
  addSignal(signals.wishlistIds, 2);
  addSignal(signals.purchasedIds, 3);
  const averageSignalPrice = signalPrices.length
    ? signalPrices.reduce((sum, p) => sum + p, 0) / signalPrices.length
    : null;

  return catalog
    .filter((product) =>
      !excludedIds.has(product.id) &&
      (product.stockQuantity === null || product.stockQuantity === undefined || product.stockQuantity > 0),
    )
    .sort((left, right) => {
      const categoryDifference =
        (categoryScores.get(right.category) ?? 0) - (categoryScores.get(left.category) ?? 0);
      if (categoryDifference) return categoryDifference;
      const ratingDifference = (right.averageRating ?? 0) - (left.averageRating ?? 0);
      if (ratingDifference) return ratingDifference;
      if (averageSignalPrice !== null) {
        const leftGap = Math.abs(left.price - averageSignalPrice);
        const rightGap = Math.abs(right.price - averageSignalPrice);
        if (Math.abs(leftGap - rightGap) > 5) return leftGap - rightGap;
      }
      const reviewDifference = (right.reviewCount ?? 0) - (left.reviewCount ?? 0);
      if (reviewDifference) return reviewDifference;
      return left.name.localeCompare(right.name);
    })
    .slice(0, Math.max(0, limit));
}

const usdFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 2,
});

export function formatMoney(amount: number) {
  return usdFormatter.format(amount);
}
