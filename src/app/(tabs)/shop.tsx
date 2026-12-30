import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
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
  CompareBanner,
  Heading,
  PageHeader,
  ProductCard,
  Screen,
  getGridMetrics,
  serifFont,
} from '../../components/store-ui';
import { ProductGridSkeleton } from '../../components/skeleton';
import { useStore } from '../../store/store-context';
import { usePreferences, useSearchHistory } from '../../store/preferences-context';
import type { SavedSearch } from '../../store/commerce';
import { peekCachedProducts, searchProducts } from '../../services/products-api';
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

function RowGap() {
  return <View style={styles.rowGap} />;
}

export default function ShopScreen() {
  const params = useLocalSearchParams<{ q?: string; category?: string }>();
  const paramQuery = typeof params.q === 'string' ? params.q : '';
  const paramCategory = typeof params.category === 'string' ? params.category : '';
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
  const { colors, formatPrice } = usePreferences();
  const { recentSearches, addRecentSearch, removeRecentSearch, clearRecentSearches } = useSearchHistory();
  const categories = useMemo(() => ['All', ...productCategories], [productCategories]);
  const [query, setQuery] = useState(paramQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(paramQuery);
  const [category, setCategory] = useState(paramCategory || 'All');
  const [sort, setSort] = useState<(typeof sortOptions)[number]['value']>('featured');
  const [maxPrice, setMaxPrice] = useState<number | null>(null);
  const [onlyInStock, setOnlyInStock] = useState(false);
  const [minRating, setMinRating] = useState<number | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const initialCache = useMemo(
    () =>
      peekCachedProducts({
        query: paramQuery,
        category: paramCategory || 'All',
        sort: 'featured',
        limit: PAGE_SIZE,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const [shownProducts, setShownProducts] = useState<Product[]>(() =>
    initialCache?.products ??
    (!paramQuery && (!paramCategory || paramCategory === 'All') ? cachedProducts : []),
  );
  const [hasMore, setHasMore] = useState(initialCache?.hasMore ?? false);
  const [pageOffset, setPageOffset] = useState(0);
  const [loading, setLoading] = useState(!initialCache && shownProducts.length === 0);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const { width } = useWindowDimensions();
  const { columns, sidePadding, cardWidth } = getGridMetrics(width);
  const typeaheadSuggestions = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (trimmed.length < 2) return [];
    const seen = new Set<string>();
    const results: string[] = [];
    for (const product of cachedProducts) {
      if (product.name.toLowerCase().includes(trimmed) && !seen.has(product.name)) {
        seen.add(product.name);
        results.push(product.name);
      }
      if (product.category.toLowerCase().includes(trimmed) && !seen.has(product.category)) {
        seen.add(product.category);
        results.push(product.category);
      }
      if (results.length >= 5) break;
    }
    return results;
  }, [cachedProducts, query]);
  const wishlistSet = useMemo(() => new Set(wishlist), [wishlist]);
  const comparisonSet = useMemo(() => new Set(comparison), [comparison]);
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
  const lastParamsRef = useRef(`${paramQuery}|${paramCategory}`);
  useScreenPerformance('screen.shop.ready', !loading);

  // Sync route params when navigating from Home/other screens after Shop is already mounted
  useEffect(() => {
    const nextParams = `${paramQuery}|${paramCategory}`;
    if (nextParams === lastParamsRef.current) return;
    lastParamsRef.current = nextParams;
    setQuery(paramQuery);
    setDebouncedQuery(paramQuery);
    setCategory(paramCategory || 'All');
    setLoading(true);
    setSearchError('');
  }, [paramQuery, paramCategory]);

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
          setShownProducts(
            filterProducts(
              debouncedQuery,
              category,
              sort,
              cachedProductsRef.current,
              maxPrice,
              onlyInStock,
              minRating,
            ),
          );
          setPageOffset(0);
          setHasMore(false);
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
          setRefreshing(false);
        }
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

  const loadMore = useCallback(async () => {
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
        setPageOffset((current) => (current === pageOffset ? requestOffset : current));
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
  }, [
    category,
    debouncedQuery,
    hasMore,
    loading,
    maxPrice,
    mergeProducts,
    minRating,
    onlyInStock,
    pageOffset,
    searchKey,
    sort,
  ]);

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

  const clearFilters = useCallback(() => {
    setLoading(true);
    setSearchError('');
    setQuery('');
    setDebouncedQuery('');
    setCategory('All');
    setMaxPrice(null);
    setOnlyInStock(false);
    setMinRating(null);
    setSort('featured');
  }, []);

  const applySavedSearch = useCallback((search: SavedSearch) => {
    setQuery(search.query);
    setDebouncedQuery(search.query);
    setCategory(categories.includes(search.category) ? search.category : 'All');
    setMaxPrice(search.maxPrice);
    setOnlyInStock(search.onlyInStock);
    setMinRating(search.minRating);
    setSort(search.sort);
    setLoading(true);
    setSearchError('');
  }, [categories]);

  const updateQuery = useCallback((value: string) => {
    setLoading(true);
    setSearchError('');
    setQuery(value);
  }, []);

  const submitQuery = useCallback((value = query) => {
    const trimmed = value.trim();
    if (trimmed) addRecentSearch(trimmed);
    setQuery(trimmed);
    setDebouncedQuery(trimmed);
  }, [addRecentSearch, query]);

  const retrySearch = useCallback(() => {
    setLoading(true);
    setSearchError('');
    setRefreshKey((key) => key + 1);
  }, []);

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    setSearchError('');
    setRefreshKey((key) => key + 1);
  }, []);

  const renderItem = useCallback(
    ({ item }: { item: Product }) => (
      <ProductCard
        product={item}
        saved={wishlistSet.has(item.id)}
        compared={comparisonSet.has(item.id)}
        toggleSaved={toggleSaved}
        toggleCompare={toggleCompare}
        addProduct={addProduct}
        cardWidth={cardWidth}
      />
    ),
    [addProduct, cardWidth, comparisonSet, toggleCompare, toggleSaved, wishlistSet],
  );

  const listHeader = useMemo(() => (
    <View>
      <PageHeader subtitle="Find a little something good." />
      <Heading kicker="THE GOOD STUFF" title="Shop the collection." />
      <View style={styles.searchRow}>
        <View style={[styles.search, { backgroundColor: colors.white, borderColor: colors.line }]}>
          <Text style={[styles.searchIcon, { color: colors.green }]}>⌕</Text>
          <TextInput
            value={query}
            onChangeText={updateQuery}
            onSubmitEditing={() => submitQuery()}
            returnKeyType="search"
            placeholder="Search products"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Search products"
            style={[styles.searchInput, { color: colors.ink }]}
          />
          {query ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              onPress={() => updateQuery('')}
              style={styles.clearSearch}
            >
              <Text style={[styles.clear, { color: colors.muted }]}>×</Text>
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
            { backgroundColor: colors.white, borderColor: colors.line },
            (filtersOpen || activeAdvancedFilterCount > 0) && {
              backgroundColor: colors.green,
              borderColor: colors.green,
            },
          ]}
        >
          <Text
            style={[
              styles.filterToggleText,
              { color: colors.ink },
              (filtersOpen || activeAdvancedFilterCount > 0) && {
                color: colors.isDark ? '#141714' : '#FFFFFF',
              },
            ]}
          >
            Filters{activeAdvancedFilterCount ? ` (${activeAdvancedFilterCount})` : ''}
          </Text>
        </Pressable>
      </View>

      {typeaheadSuggestions.length ? (
        <View style={[styles.suggestionBox, { backgroundColor: colors.white, borderColor: colors.line }]}>
          {typeaheadSuggestions.map((suggestion, index) => (
            <Pressable
              key={suggestion}
              accessibilityRole="button"
              onPress={() => submitQuery(suggestion)}
              style={[
                styles.suggestionRow,
                index < typeaheadSuggestions.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
              ]}
            >
              <Text style={[styles.suggestionText, { color: colors.ink }]}>⌕  {suggestion}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {recentSearches.length && !query.trim() ? (
        <View style={styles.recentHeaderWrap}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.savedList}
            style={styles.recentWrap}
          >
            {recentSearches.map((term) => (
              <View
                key={term}
                style={[styles.savedItem, { backgroundColor: colors.white, borderColor: colors.line }]}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Search again for ${term}`}
                  onPress={() => submitQuery(term)}
                  style={styles.savedApply}
                >
                  <Text style={[styles.savedText, { color: colors.muted }]}>↺ {term}</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Remove recent search ${term}`}
                  onPress={() => removeRecentSearch(term)}
                  style={styles.savedRemove}
                >
                  <Text style={[styles.savedRemoveText, { color: colors.muted }]}>×</Text>
                </Pressable>
              </View>
            ))}
          </ScrollView>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear all recent searches"
            onPress={clearRecentSearches}
            style={styles.clearAllBtn}
          >
            <Text style={[styles.secondaryActionText, { color: colors.muted }]}>Clear</Text>
          </Pressable>
        </View>
      ) : null}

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
              style={[
                styles.chip,
                { backgroundColor: colors.white, borderColor: colors.line },
                selected && { backgroundColor: colors.green, borderColor: colors.green },
              ]}
            >
              <Text
                style={[
                  styles.chipText,
                  { color: colors.ink },
                  selected && { color: colors.isDark ? '#141714' : '#FFFFFF' },
                ]}
              >
                {item}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {filtersOpen ? (
        <View style={[styles.filterPanel, { backgroundColor: colors.white, borderColor: colors.line }]}>
          <View style={styles.filterGroup}>
            <Text style={[styles.filterTitle, { color: colors.muted }]}>Price & availability</Text>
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
                    style={[
                      styles.priceChip,
                      { backgroundColor: colors.paper, borderColor: colors.line },
                      selected && { backgroundColor: colors.green, borderColor: colors.green },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        { color: colors.ink },
                        selected && { color: colors.isDark ? '#141714' : '#FFFFFF' },
                      ]}
                    >
                      {option.value !== null ? `≤ ${formatPrice(option.value)}` : option.label}
                    </Text>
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
                style={[
                  styles.priceChip,
                  { backgroundColor: colors.paper, borderColor: colors.line },
                  onlyInStock && { backgroundColor: colors.green, borderColor: colors.green },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: colors.ink },
                    onlyInStock && { color: colors.isDark ? '#141714' : '#FFFFFF' },
                  ]}
                >
                  {onlyInStock ? '✓ In stock' : 'In stock'}
                </Text>
              </Pressable>
            </View>
          </View>
          <View style={styles.filterGroup}>
            <Text style={[styles.filterTitle, { color: colors.muted }]}>Customer rating</Text>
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
                    style={[
                      styles.priceChip,
                      { backgroundColor: colors.paper, borderColor: colors.line },
                      selected && { backgroundColor: colors.green, borderColor: colors.green },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        { color: colors.ink },
                        selected && { color: colors.isDark ? '#141714' : '#FFFFFF' },
                      ]}
                    >
                      {option.value ? `★ ${option.label}` : option.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
          <View style={styles.filterGroupLast}>
            <Text style={[styles.filterTitle, { color: colors.muted }]}>Sort by</Text>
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
                    style={[
                      styles.priceChip,
                      { backgroundColor: colors.paper, borderColor: colors.line },
                      selected && { backgroundColor: colors.green, borderColor: colors.green },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        { color: colors.ink },
                        selected && { color: colors.isDark ? '#141714' : '#FFFFFF' },
                      ]}
                    >
                      {option.label}
                    </Text>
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
            <Text style={[styles.secondaryActionText, { color: colors.green }]}>＋ Save this search</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear all search filters and sorting"
            onPress={clearFilters}
            style={styles.secondaryAction}
          >
            <Text style={[styles.secondaryActionText, { color: colors.green }]}>Clear all</Text>
          </Pressable>
        </View>
      ) : null}

      {savedSearches.length ? (
        <View style={styles.savedSearches}>
          <Text style={[styles.savedTitle, { color: colors.muted }]}>Your saved searches</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.savedList}>
            {savedSearches.map((search) => (
              <View
                key={`${search.query}:${search.category}:${search.maxPrice}:${search.onlyInStock}:${search.minRating}:${search.sort}`}
                style={[styles.savedItem, { backgroundColor: colors.white, borderColor: colors.line }]}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Apply saved search ${search.query || search.category}`}
                  onPress={() => applySavedSearch(search)}
                  style={styles.savedApply}
                >
                  <Text style={[styles.savedText, { color: colors.ink }]}>
                    {[
                      search.query,
                      search.category !== 'All' ? search.category : '',
                      search.maxPrice !== null ? `≤ ${formatPrice(search.maxPrice)}` : '',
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
                  <Text style={[styles.savedRemoveText, { color: colors.muted }]}>×</Text>
                </Pressable>
              </View>
            ))}
          </ScrollView>
        </View>
      ) : null}

      <CompareBanner />

      <Text accessibilityLiveRegion="polite" style={[styles.resultCount, { color: colors.muted }]}>
        Showing {shownProducts.length} {shownProducts.length === 1 ? 'product' : 'products'}{hasMore ? ' · Scroll for more' : ''}
      </Text>
      {searchError ? (
        <View style={[styles.searchError, { backgroundColor: colors.white, borderColor: colors.line }]}>
          <Text accessibilityRole="alert" style={[styles.searchErrorText, { color: colors.danger }]}>
            {shownProducts.length ? 'Showing saved catalogue results. ' : ''}{searchError}
          </Text>
          <ActionButton title="Retry search" onPress={retrySearch} secondary />
        </View>
      ) : null}
    </View>
  ), [
    activeAdvancedFilterCount,
    applySavedSearch,
    categories,
    category,
    clearFilters,
    clearRecentSearches,
    colors,
    filtersOpen,
    formatPrice,
    hasActiveFilters,
    hasMore,
    maxPrice,
    minRating,
    onlyInStock,
    query,
    recentSearches,
    removeRecentSearch,
    removeSavedSearch,
    retrySearch,
    saveSearch,
    savedSearches,
    searchError,
    shownProducts.length,
    sort,
    submitQuery,
    typeaheadSuggestions,
    updateQuery,
  ]);

  const emptyContent = loading ? (
    <ProductGridSkeleton cardWidth={cardWidth} count={columns * 2} />
  ) : (
    <View style={styles.noResults}>
      <Text style={[styles.noResultsIcon, { color: colors.green }]}>⌕</Text>
      <Text style={[styles.noResultsTitle, { color: colors.ink }]}>Nothing found just yet.</Text>
      <Text style={[styles.noResultsBody, { color: colors.muted }]}>Try a different search or pick another category.</Text>
    </View>
  );

  const footerContent = loadingMore ? (
    <View style={styles.loadingMore}>
      <ActivityIndicator color={colors.green} />
      <Text style={[styles.loadingText, { color: colors.muted }]}>Finding more good things…</Text>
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
        ItemSeparatorComponent={RowGap}
        renderItem={renderItem}
        extraData={`${wishlist.join(',')}|${comparison.join(',')}|${colors.isDark}`}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={emptyContent}
        ListFooterComponent={footerContent ?? undefined}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.green}
            colors={[colors.green]}
          />
        }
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
    marginBottom: 10,
  },
  search: {
    flex: 1,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  searchIcon: { fontSize: 20, marginRight: 8 },
  searchInput: { flex: 1, fontSize: 15, paddingVertical: 8 },
  clearSearch: { minWidth: 38, minHeight: 38, alignItems: 'center', justifyContent: 'center' },
  clear: { fontSize: 22, paddingHorizontal: 4 },
  filterToggle: {
    minHeight: 48,
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
  },
  filterToggleText: { fontSize: 13, fontWeight: '700' },
  recentHeaderWrap: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  recentWrap: { flex: 1 },
  clearAllBtn: { minHeight: 34, justifyContent: 'center', paddingHorizontal: 4 },
  suggestionBox: { borderWidth: 1, borderRadius: 12, marginBottom: 10, overflow: 'hidden' },
  suggestionRow: { minHeight: 42, justifyContent: 'center', paddingHorizontal: 14 },
  suggestionText: { fontSize: 13.5 },
  categoryStripWrap: { marginBottom: 12 },
  categoryStrip: { gap: 8, paddingRight: 4 },
  filterPanel: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
  },
  filterActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, marginBottom: 8 },
  secondaryAction: { minHeight: 38, justifyContent: 'center', paddingHorizontal: 2 },
  secondaryActionText: { fontSize: 13, fontWeight: '700' },
  savedSearches: { marginBottom: 12 },
  savedTitle: { fontSize: 12, fontWeight: '700', marginBottom: 6 },
  savedList: { gap: 8, paddingRight: 4 },
  savedItem: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 18,
  },
  savedApply: { minHeight: 38, justifyContent: 'center', paddingLeft: 12, paddingRight: 4 },
  savedText: { fontSize: 12, fontWeight: '600' },
  savedRemove: { minWidth: 36, minHeight: 38, alignItems: 'center', justifyContent: 'center' },
  savedRemoveText: { fontSize: 18 },
  filterGroup: { marginBottom: 14 },
  filterGroupLast: { marginBottom: 0 },
  filterTitle: { fontSize: 12, fontWeight: '700', marginBottom: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 40,
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 14,
  },
  priceChip: {
    minHeight: 38,
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 19,
    paddingHorizontal: 12,
  },
  chipText: { fontSize: 13, fontWeight: '600' },
  resultCount: { fontSize: 12, marginBottom: 12 },
  noResults: { alignItems: 'center', paddingVertical: 55 },
  noResultsIcon: { fontSize: 34 },
  noResultsTitle: { fontFamily: serifFont, fontSize: 20, marginTop: 11 },
  noResultsBody: { fontSize: 14, textAlign: 'center', marginTop: 7 },
  loadingMore: { alignItems: 'center', paddingVertical: 18 },
  loadingText: { fontSize: 13, marginTop: 10 },
  loadMore: { marginTop: 14, marginBottom: 16 },
  searchError: {
    borderWidth: 1,
    borderRadius: 14,
    gap: 10,
    padding: 15,
    marginBottom: 14,
  },
  searchErrorText: { fontSize: 13, lineHeight: 19 },
});
