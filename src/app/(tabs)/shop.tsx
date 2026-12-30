import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { filterProducts, type Product } from '../../data/products';
import {
  ActionButton,
  Heading,
  PageHeader,
  ProductCard,
  Screen,
  getGridMetrics,
  serifFont,
  theme,
} from '../../components/store-ui';
import { useStore } from '../../store/store-context';
import type { SavedSearch } from '../../store/commerce';
import { searchProducts } from '../../services/products-api';
import { errorMessage } from '../../lib/error-message';
import { useScreenPerformance } from '../../lib/performance-monitor';

const PAGE_SIZE = 24;
const sortOptions = [
  { label: 'Featured', value: 'featured' },
  { label: 'Price: low to high', value: 'price-low' },
  { label: 'Price: high to low', value: 'price-high' },
  { label: 'Top rated', value: 'rating-high' },
] as const;

const priceOptions: { label: string; value: number | null }[] = [
  { label: 'Any price', value: null },
  { label: '≤ $25', value: 25 },
  { label: '≤ $50', value: 50 },
  { label: '≤ $100', value: 100 },
];

const ratingOptions: { label: string; value: number | null }[] = [
  { label: 'Any rating', value: null },
  { label: '4+ stars', value: 4 },
  { label: '3+ stars', value: 3 },
];

export default function ShopScreen() {
  const params = useLocalSearchParams<{ q?: string; category?: string }>();
  const {
    categories: productCategories,
    products: cachedProducts,
    savedSearches,
    saveSearch,
    removeSavedSearch,
    mergeProducts,
    wishlist,
    comparison,
    toggleSaved,
    toggleCompare,
    addProduct,
  } = useStore();
  const categories = ['All', ...productCategories];
  const [query, setQuery] = useState(typeof params.q === 'string' ? params.q : '');
  const [debouncedQuery, setDebouncedQuery] = useState(query);
  const [category, setCategory] = useState(typeof params.category === 'string' ? params.category : 'All');
  const [sort, setSort] = useState<(typeof sortOptions)[number]['value']>('featured');
  const [maxPrice, setMaxPrice] = useState<number | null>(null);
  const [onlyInStock, setOnlyInStock] = useState(false);
  const [minRating, setMinRating] = useState<number | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [shownProducts, setShownProducts] = useState<Product[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [pageOffset, setPageOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const { width } = useWindowDimensions();
  const { columns, sidePadding } = getGridMetrics(width);
  const searchKey = [
    debouncedQuery,
    category,
    sort,
    maxPrice,
    onlyInStock,
    minRating,
    refreshKey,
  ].join('|');
  const searchKeyRef = useRef(searchKey);
  const cachedProductsRef = useRef(cachedProducts);
  const loadingMoreRef = useRef(false);
  useScreenPerformance('screen.shop.ready', !loading);

  useEffect(() => {
    searchKeyRef.current = searchKey;
  }, [searchKey]);

  useEffect(() => {
    cachedProductsRef.current = cachedProducts;
  }, [cachedProducts]);

  useEffect(() => {
    const timeout = setTimeout(() => setDebouncedQuery(query.trim()), 250);
    return () => clearTimeout(timeout);
  }, [query]);

  useEffect(() => {
    let active = true;
    searchProducts({
      query: debouncedQuery,
      category,
      sort,
      maxPrice,
      onlyInStock,
      minRating,
      limit: PAGE_SIZE,
    })
      .then((page) => {
        if (!active) return;
        setShownProducts(page.products);
        setPageOffset(0);
        setHasMore(page.hasMore);
        setSearchError('');
        mergeProducts(page.products);
      })
      .catch((error: unknown) => {
        if (active) {
          setSearchError(errorMessage(error, 'Could not search the product collection.'));
          setShownProducts(filterProducts(
            debouncedQuery,
            category,
            sort,
            cachedProductsRef.current,
            maxPrice,
            onlyInStock,
            minRating,
          ));
          setPageOffset(0);
          setHasMore(false);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [
    debouncedQuery,
    category,
    sort,
    maxPrice,
    onlyInStock,
    minRating,
    refreshKey,
    mergeProducts,
  ]);

  const loadMore = async () => {
    if (loadingMoreRef.current || loading || !hasMore) return;
    const requestKey = searchKey;
    const requestOffset = pageOffset + PAGE_SIZE;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    setSearchError('');
    try {
      const page = await searchProducts({
        query: debouncedQuery,
        category,
        sort,
        maxPrice,
        onlyInStock,
        minRating,
        offset: requestOffset,
        limit: PAGE_SIZE,
      });
      if (searchKeyRef.current === requestKey) {
        setShownProducts((current) => {
          const existingIds = new Set(current.map((product) => product.id));
          return [
            ...current,
            ...page.products.filter((product) => !existingIds.has(product.id)),
          ];
        });
        setPageOffset((current) => current === pageOffset ? requestOffset : current);
        setHasMore(page.hasMore);
        mergeProducts(page.products);
      }
    } catch (error) {
      if (searchKeyRef.current === requestKey) {
        setSearchError(errorMessage(error, 'Could not load more products.'));
      }
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  };

  const activeAdvancedFilterCount =
    (maxPrice !== null ? 1 : 0) +
    (onlyInStock ? 1 : 0) +
    (minRating !== null ? 1 : 0) +
    (sort !== 'featured' ? 1 : 0);

  const hasActiveFilters = Boolean(
    query.trim() ||
    category !== 'All' ||
    activeAdvancedFilterCount > 0,
  );

  const clearFilters = () => {
    setLoading(true);
    setSearchError('');
    setQuery('');
    setDebouncedQuery('');
    setCategory('All');
    setMaxPrice(null);
    setOnlyInStock(false);
    setMinRating(null);
    setSort('featured');
  };

  const applySavedSearch = (search: SavedSearch) => {
    setQuery(search.query);
    setDebouncedQuery(search.query);
    setCategory(categories.includes(search.category) ? search.category : 'All');
    setMaxPrice(search.maxPrice);
    setOnlyInStock(search.onlyInStock);
    setMinRating(search.minRating);
    setSort(search.sort);
    setLoading(true);
    setSearchError('');
  };

  const updateQuery = (value: string) => {
    setLoading(true);
    setSearchError('');
    setQuery(value);
  };

  const retrySearch = () => {
    setLoading(true);
    setSearchError('');
    setRefreshKey((key) => key + 1);
  };

  const listHeader = (
    <View>
      <PageHeader subtitle="Find a little something good." />
      <Heading kicker="THE GOOD STUFF" title="Shop the collection." />
      <View style={styles.searchRow}>
        <View style={styles.search}>
          <Text style={styles.searchIcon}>⌕</Text>
          <TextInput
            value={query}
            onChangeText={updateQuery}
            onSubmitEditing={() => setDebouncedQuery(query.trim())}
            returnKeyType="search"
            placeholder="Search products"
            placeholderTextColor="#8B8E86"
            accessibilityLabel="Search products"
            style={styles.searchInput}
          />
          {query ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              onPress={() => updateQuery('')}
              style={styles.clearSearch}
            >
              <Text style={styles.clear}>×</Text>
            </Pressable>
          ) : null}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Filters${activeAdvancedFilterCount ? `, ${activeAdvancedFilterCount} active` : ''}`}
          accessibilityState={{ expanded: filtersOpen }}
          onPress={() => setFiltersOpen((open) => !open)}
          style={[
            styles.filterToggle,
            (filtersOpen || activeAdvancedFilterCount > 0) && styles.filterToggleActive,
          ]}
        >
          <Text
            style={[
              styles.filterToggleText,
              (filtersOpen || activeAdvancedFilterCount > 0) && styles.filterToggleTextActive,
            ]}
          >
            Filters{activeAdvancedFilterCount ? ` (${activeAdvancedFilterCount})` : ''}
          </Text>
        </Pressable>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.categoryStrip}
        style={styles.categoryStripWrap}
      >
        {categories.map((item) => {
          const selected = item === category;
          return (
            <Pressable
              key={item}
              accessibilityRole="button"
              accessibilityLabel={`${item} category`}
              accessibilityState={{ selected }}
              onPress={() => {
                setLoading(true);
                setSearchError('');
                setCategory(item);
              }}
              style={[styles.chip, selected && styles.chipSelected]}
            >
              <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{item}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {filtersOpen ? (
        <View style={styles.filterPanel}>
          <View style={styles.filterGroup}>
            <Text style={styles.filterTitle}>Price & availability</Text>
            <View style={styles.chips}>
              {priceOptions.map((option) => {
                const selected = maxPrice === option.value;
                return (
                  <Pressable
                    key={option.label}
                    accessibilityRole="button"
                    accessibilityLabel={`Maximum price ${option.label}`}
                    accessibilityState={{ selected }}
                    onPress={() => {
                      setLoading(true);
                      setSearchError('');
                      setMaxPrice(option.value);
                    }}
                    style={[styles.priceChip, selected && styles.chipSelected]}
                  >
                    <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{option.label}</Text>
                  </Pressable>
                );
              })}
              <Pressable
                accessibilityRole="checkbox"
                accessibilityLabel="Only show products currently in stock"
                accessibilityState={{ checked: onlyInStock }}
                onPress={() => {
                  setLoading(true);
                  setSearchError('');
                  setOnlyInStock((current) => !current);
                }}
                style={[styles.priceChip, onlyInStock && styles.chipSelected]}
              >
                <Text style={[styles.chipText, onlyInStock && styles.chipTextSelected]}>
                  {onlyInStock ? '✓ In stock' : 'In stock'}
                </Text>
              </Pressable>
            </View>
          </View>
          <View style={styles.filterGroup}>
            <Text style={styles.filterTitle}>Customer rating</Text>
            <View style={styles.chips}>
              {ratingOptions.map((option) => {
                const selected = minRating === option.value;
                return (
                  <Pressable
                    key={option.label}
                    accessibilityRole="button"
                    accessibilityLabel={`Minimum rating ${option.label}`}
                    accessibilityState={{ selected }}
                    onPress={() => {
                      setLoading(true);
                      setSearchError('');
                      setMinRating(option.value);
                    }}
                    style={[styles.priceChip, selected && styles.chipSelected]}
                  >
                    <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                      {option.value ? `★ ${option.label}` : option.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
          <View style={styles.filterGroupLast}>
            <Text style={styles.filterTitle}>Sort by</Text>
            <View style={styles.chips}>
              {sortOptions.map((option) => {
                const selected = sort === option.value;
                return (
                  <Pressable
                    key={option.value}
                    accessibilityRole="button"
                    accessibilityLabel={`Sort by ${option.label}`}
                    accessibilityState={{ selected }}
                    onPress={() => {
                      setLoading(true);
                      setSearchError('');
                      setSort(option.value);
                    }}
                    style={[styles.priceChip, selected && styles.chipSelected]}
                  >
                    <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{option.label}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      ) : null}

      {hasActiveFilters ? (
        <View style={styles.filterActions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Save current search and filters"
            onPress={() => saveSearch(query, category, maxPrice, onlyInStock, sort, minRating)}
            style={styles.secondaryAction}
          >
            <Text style={styles.secondaryActionText}>＋ Save this search</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear all search filters and sorting"
            onPress={clearFilters}
            style={styles.secondaryAction}
          >
            <Text style={styles.secondaryActionText}>Clear all</Text>
          </Pressable>
        </View>
      ) : null}

      {savedSearches.length ? (
        <View style={styles.savedSearches}>
          <Text style={styles.savedTitle}>Your saved searches</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.savedList}>
            {savedSearches.map((search) => (
              <View
                key={`${search.query}:${search.category}:${search.maxPrice}:${search.onlyInStock}:${search.minRating}:${search.sort}`}
                style={styles.savedItem}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Apply saved search ${search.query || search.category}`}
                  onPress={() => applySavedSearch(search)}
                  style={styles.savedApply}
                >
                  <Text style={styles.savedText}>
                    {[
                      search.query,
                      search.category !== 'All' ? search.category : '',
                      search.maxPrice !== null ? `≤ $${search.maxPrice}` : '',
                      search.onlyInStock ? 'In stock' : '',
                      search.minRating !== null ? `${search.minRating}+ stars` : '',
                      search.sort === 'rating-high' ? 'Top rated' : '',
                    ].filter(Boolean).join(' · ') || 'All products'}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Remove saved search"
                  onPress={() => removeSavedSearch(search)}
                  style={styles.savedRemove}
                >
                  <Text style={styles.savedRemoveText}>×</Text>
                </Pressable>
              </View>
            ))}
          </ScrollView>
        </View>
      ) : null}

      <Text accessibilityLiveRegion="polite" style={styles.resultCount}>
        Showing {shownProducts.length} {shownProducts.length === 1 ? 'product' : 'products'}{hasMore ? ' · Scroll for more' : ''}
      </Text>
      {searchError ? (
        <View style={styles.searchError}>
          <Text accessibilityRole="alert" style={styles.searchErrorText}>
            {shownProducts.length ? 'Showing saved catalogue results. ' : ''}{searchError}
          </Text>
          <ActionButton title="Retry search" onPress={retrySearch} secondary />
        </View>
      ) : null}
    </View>
  );

  const emptyContent = loading ? (
    <View style={styles.loading}>
      <ActivityIndicator color={theme.green} />
      <Text style={styles.loadingText}>Finding good things…</Text>
    </View>
  ) : (
    <View style={styles.noResults}>
      <Text style={styles.noResultsIcon}>⌕</Text>
      <Text style={styles.noResultsTitle}>Nothing found just yet.</Text>
      <Text style={styles.noResultsBody}>Try a different search or pick another category.</Text>
    </View>
  );

  const footerContent = loadingMore ? (
    <View style={styles.loadingMore}>
      <ActivityIndicator color={theme.green} />
      <Text style={styles.loadingText}>Finding more good things…</Text>
    </View>
  ) : hasMore ? (
    <View style={styles.loadMore}>
      <ActionButton
        title="Load more products"
        accessibilityHint="Loads the next page of catalogue results"
        onPress={() => void loadMore()}
        secondary
        disabled={loading}
      />
    </View>
  ) : null;

  return (
    <Screen scroll={false} edges={['top', 'left', 'right']} contentStyle={styles.screenContent}>
      <FlatList
        key={`shop-grid-${columns}`}
        style={styles.list}
        contentContainerStyle={[
          styles.listContent,
          { paddingHorizontal: sidePadding },
        ]}
        data={shownProducts}
        keyExtractor={(product) => product.id}
        numColumns={columns}
        columnWrapperStyle={styles.productRow}
        ItemSeparatorComponent={() => <View style={styles.rowGap} />}
        renderItem={({ item }) => (
          <ProductCard
            product={item}
            saved={wishlist.includes(item.id)}
            compared={comparison.includes(item.id)}
            toggleSaved={toggleSaved}
            toggleCompare={toggleCompare}
            addProduct={addProduct}
          />
        )}
        extraData={`${wishlist.join(',')}|${comparison.join(',')}`}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={emptyContent}
        ListFooterComponent={footerContent ?? undefined}
        onEndReached={() => {
          if (hasMore && !loading && !loadingMore) void loadMore();
        }}
        onEndReachedThreshold={0.6}
        initialNumToRender={columns * 4}
        maxToRenderPerBatch={columns * 4}
        windowSize={7}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  screenContent: { flex: 1 },
  list: { flex: 1, width: '100%' },
  listContent: {
    width: '100%',
    maxWidth: 960,
    alignSelf: 'center',
    paddingTop: 12,
    paddingBottom: 24,
  },
  productRow: { gap: 12, justifyContent: 'flex-start' },
  rowGap: { height: 12 },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  search: {
    flex: 1,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.white,
    borderColor: theme.line,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  searchIcon: { color: theme.green, fontSize: 20, marginRight: 8 },
  searchInput: { flex: 1, color: theme.ink, fontSize: 15, paddingVertical: 8 },
  clearSearch: { minWidth: 38, minHeight: 38, alignItems: 'center', justifyContent: 'center' },
  clear: { color: theme.muted, fontSize: 22, paddingHorizontal: 4 },
  filterToggle: {
    minHeight: 48,
    justifyContent: 'center',
    backgroundColor: theme.white,
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 12,
    paddingHorizontal: 14,
  },
  filterToggleActive: {
    backgroundColor: theme.green,
    borderColor: theme.green,
  },
  filterToggleText: { color: theme.ink, fontSize: 13, fontWeight: '700' },
  filterToggleTextActive: { color: theme.white },
  categoryStripWrap: { marginBottom: 12 },
  categoryStrip: { gap: 8, paddingRight: 4 },
  filterPanel: {
    backgroundColor: theme.white,
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
  },
  filterActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, marginBottom: 8 },
  secondaryAction: { minHeight: 38, justifyContent: 'center', paddingHorizontal: 2 },
  secondaryActionText: { color: theme.green, fontSize: 13, fontWeight: '700' },
  savedSearches: { marginBottom: 12 },
  savedTitle: { color: theme.muted, fontSize: 12, fontWeight: '700', marginBottom: 6 },
  savedList: { gap: 8, paddingRight: 4 },
  savedItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.white,
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 18,
  },
  savedApply: { minHeight: 38, justifyContent: 'center', paddingLeft: 12, paddingRight: 4 },
  savedText: { color: theme.ink, fontSize: 12, fontWeight: '600' },
  savedRemove: { minWidth: 36, minHeight: 38, alignItems: 'center', justifyContent: 'center' },
  savedRemoveText: { color: theme.muted, fontSize: 18 },
  filterGroup: { marginBottom: 14 },
  filterGroupLast: { marginBottom: 0 },
  filterTitle: { color: theme.muted, fontSize: 12, fontWeight: '700', marginBottom: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 40,
    justifyContent: 'center',
    backgroundColor: theme.white,
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 20,
    paddingHorizontal: 14,
  },
  priceChip: {
    minHeight: 38,
    justifyContent: 'center',
    backgroundColor: theme.paper,
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 19,
    paddingHorizontal: 12,
  },
  chipSelected: { backgroundColor: theme.green, borderColor: theme.green },
  chipText: { color: theme.ink, fontSize: 13, fontWeight: '600' },
  chipTextSelected: { color: theme.white },
  resultCount: { color: theme.muted, fontSize: 12, marginBottom: 12 },
  noResults: { alignItems: 'center', paddingVertical: 55 },
  noResultsIcon: { color: theme.green, fontSize: 34 },
  noResultsTitle: { color: theme.ink, fontFamily: serifFont, fontSize: 20, marginTop: 11 },
  noResultsBody: { color: theme.muted, fontSize: 14, textAlign: 'center', marginTop: 7 },
  loading: { alignItems: 'center', paddingVertical: 48 },
  loadingMore: { alignItems: 'center', paddingVertical: 18 },
  loadingText: { color: theme.muted, fontSize: 13, marginTop: 10 },
  loadMore: { marginTop: 14, marginBottom: 16 },
  searchError: {
    backgroundColor: theme.white,
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 14,
    gap: 10,
    padding: 15,
    marginBottom: 14,
  },
  searchErrorText: { color: theme.danger, fontSize: 13, lineHeight: 19 },
});
