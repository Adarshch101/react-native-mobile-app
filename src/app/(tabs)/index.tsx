import { Link, router } from 'expo-router';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useCatalog, useStore } from '../../store/store-context';
import { usePreferences, useSearchHistory } from '../../store/preferences-context';
import { useAuth } from '../../auth/auth-context';
import { getProductsByIds } from '../../services/products-api';
import { listPurchasedProductIds } from '../../services/orders-api';
import {
  ActionButton,
  CompareBanner,
  Heading,
  PageHeader,
  ProductGrid,
  Screen,
  getGridMetrics,
  serifFont,
  theme,
} from '../../components/store-ui';
import { CachedImage } from '../../components/cached-image';
import { ProductGridSkeleton } from '../../components/skeleton';
import { recommendProducts } from '../../data/products';
import { useScreenPerformance } from '../../lib/performance-monitor';

const HERO_SLIDES = [
  {
    id: 'home-edit',
    kicker: 'LITTLE THINGS, BETTER MADE',
    title: 'Make room for good things.',
    description: 'Thoughtful everyday essentials for a softer landing at home and wherever you go.',
    cta: 'Explore the collection',
    href: '/shop' as const,
    image: 'https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?auto=format&fit=crop&w=1400&q=85',
    label: 'Calm, sunlit home interior',
  },
  {
    id: 'slow-mornings',
    kicker: 'SEASONAL CURATION',
    title: 'Soft starts, warm rituals.',
    description: 'Hand-finished stoneware, throws, and quiet scents made to linger.',
    cta: 'Find your match',
    href: '/discover' as const,
    image: 'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1400&q=85',
    label: 'Warm knit throw on calm sofa',
  },
  {
    id: 'carry-kind',
    kicker: 'EVERYDAY CARRY',
    title: 'Built for the in-betweens.',
    description: 'Recycled canvas totes and clever pouches ready for market mornings.',
    cta: 'Browse essentials',
    href: '/shop' as const,
    image: 'https://images.unsplash.com/photo-1590874103328-eac38a683ce7?auto=format&fit=crop&w=1400&q=85',
    label: 'Everyday recycled canvas tote',
  },
];

const HeroCarousel = memo(function HeroCarousel({
  heroWidth,
  compact,
}: {
  heroWidth: number;
  compact: boolean;
}) {
  const [heroIndex, setHeroIndex] = useState(0);
  const heroListRef = useRef<FlatList<(typeof HERO_SLIDES)[number]>>(null);
  const heroPausedRef = useRef(false);

  useEffect(() => {
    const interval = setInterval(() => {
      if (heroPausedRef.current) return;
      setHeroIndex((current) => {
        const next = (current + 1) % HERO_SLIDES.length;
        heroListRef.current?.scrollToIndex({ index: next, animated: true });
        return next;
      });
    }, 5000);
    return () => clearInterval(interval);
  }, []);

  const handleHeroScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const next = Math.round(event.nativeEvent.contentOffset.x / Math.max(heroWidth, 1));
      if (next >= 0 && next < HERO_SLIDES.length) setHeroIndex(next);
    },
    [heroWidth],
  );

  return (
    <View style={styles.hero}>
      <FlatList
        ref={heroListRef}
        data={HERO_SLIDES}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(slide) => slide.id}
        onScrollBeginDrag={() => {
          heroPausedRef.current = true;
        }}
        onScrollEndDrag={() => {
          heroPausedRef.current = false;
        }}
        onMomentumScrollEnd={handleHeroScroll}
        getItemLayout={(_, index) => ({
          length: heroWidth,
          offset: heroWidth * index,
          index,
        })}
        renderItem={({ item: slide }) => (
          <View style={{ width: heroWidth, position: 'relative' }}>
            <CachedImage
              uri={slide.image}
              label={slide.label}
              containerStyle={styles.heroImageFrame}
              style={styles.heroImage}
              imageWidth={640}
              recyclingKey={slide.id}
            />
            <View style={[styles.heroOverlay, compact && styles.heroOverlayCompact]}>
              <Text style={styles.heroKicker}>{slide.kicker}</Text>
              <Text style={[styles.heroTitle, compact && styles.heroTitleCompact]}>
                {slide.title}
              </Text>
              <Text style={styles.heroDescription}>{slide.description}</Text>
              <Link href={slide.href} asChild>
                <Pressable style={styles.heroButton}>
                  <Text style={styles.heroButtonText}>{slide.cta}</Text>
                  <Text style={styles.heroButtonArrow}>→</Text>
                </Pressable>
              </Link>
            </View>
          </View>
        )}
      />
      <View style={styles.heroDots} pointerEvents="none">
        {HERO_SLIDES.map((slide, index) => (
          <View
            key={slide.id}
            style={[styles.heroDot, index === heroIndex && styles.heroDotActive]}
          />
        ))}
      </View>
    </View>
  );
});

const HomeSearchBar = memo(function HomeSearchBar() {
  const { products } = useCatalog();
  const { colors } = usePreferences();
  const { recentSearches, addRecentSearch } = useSearchHistory();
  const [query, setQuery] = useState('');

  const typeaheadSuggestions = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (trimmed.length < 2) return [];
    const seen = new Set<string>();
    const results: string[] = [];
    for (const product of products) {
      if (product.name.toLowerCase().includes(trimmed) && !seen.has(product.name)) {
        seen.add(product.name);
        results.push(product.name);
      }
      if (product.category.toLowerCase().includes(trimmed) && !seen.has(product.category)) {
        seen.add(product.category);
        results.push(product.category);
      }
      if (results.length >= 4) break;
    }
    return results;
  }, [products, query]);

  const submitSearch = (value = query) => {
    const trimmed = value.trim();
    if (trimmed) addRecentSearch(trimmed);
    router.push({ pathname: '/shop', params: trimmed ? { q: trimmed } : {} });
  };

  return (
    <>
      <View
        style={[
          styles.searchBox,
          { backgroundColor: colors.white, borderColor: colors.line },
        ]}
      >
        <Text style={[styles.searchIcon, { color: colors.green }]}>⌕</Text>
        <TextInput
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={() => submitSearch()}
          returnKeyType="search"
          placeholder="Find something lovely"
          placeholderTextColor={colors.muted}
          accessibilityLabel="Search products"
          style={[styles.searchInput, { color: colors.ink }]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Search products"
          onPress={() => submitSearch()}
          style={[styles.searchAction, { backgroundColor: colors.paleGreen }]}
        >
          <Text style={[styles.searchActionText, { color: colors.green }]}>Go</Text>
        </Pressable>
      </View>

      {typeaheadSuggestions.length ? (
        <View style={[styles.suggestionBox, { backgroundColor: colors.white, borderColor: colors.line }]}>
          {typeaheadSuggestions.map((suggestion, index) => (
            <Pressable
              key={suggestion}
              accessibilityRole="button"
              onPress={() => submitSearch(suggestion)}
              style={[
                styles.suggestionRow,
                index < typeaheadSuggestions.length - 1 && {
                  borderBottomWidth: StyleSheet.hairlineWidth,
                  borderBottomColor: colors.line,
                },
              ]}
            >
              <Text style={[styles.suggestionText, { color: colors.ink }]}>⌕  {suggestion}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {recentSearches.length && !query.trim() ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.recentSearchRow}
          style={styles.recentSearchWrap}
        >
          {recentSearches.slice(0, 6).map((term) => (
            <Pressable
              key={term}
              accessibilityRole="button"
              accessibilityLabel={`Search again for ${term}`}
              onPress={() => submitSearch(term)}
              style={[
                styles.recentSearchChip,
                { backgroundColor: colors.white, borderColor: colors.line },
              ]}
            >
              <Text style={[styles.recentSearchText, { color: colors.muted }]}>↺ {term}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
    </>
  );
});

export default function HomeScreen() {
  const { width } = useWindowDimensions();
  const compact = width < 380;
  const sidePadding = width >= 900 ? 32 : 16;
  const heroWidth = Math.min(width, 960) - sidePadding * 2;
  const { cardWidth } = getGridMetrics(width);
  const { colors } = usePreferences();
  const [refreshing, setRefreshing] = useState(false);
  const [purchaseState, setPurchaseState] = useState<{
    userId: string;
    productIds: string[];
    error: string;
  } | null>(null);
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const {
    products,
    recentlyViewed,
    clearRecentlyViewed,
    wishlist,
    categories: catalogCategories,
    catalogLoading,
    mergeProducts,
    refreshCatalog,
  } = useStore();
  const categories = catalogCategories.slice(0, 3);
  const recent = useMemo(
    () =>
      recentlyViewed
        .map((productId) => products.find((product) => product.id === productId))
        .filter((product) => product !== undefined)
        .slice(0, 4),
    [products, recentlyViewed],
  );
  const recommendations = useMemo(
    () =>
      recommendProducts(products, {
        viewedIds: recentlyViewed,
        wishlistIds: wishlist,
        purchasedIds: purchaseState?.userId === userId ? purchaseState.productIds : [],
      }),
    [products, purchaseState, recentlyViewed, userId, wishlist],
  );
  useScreenPerformance('screen.home.ready', !catalogLoading);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    listPurchasedProductIds()
      .then(async (productIds) => {
        if (!active) return;
        setPurchaseState({ userId, productIds, error: '' });
        if (productIds.length) {
          const purchasedProducts = await getProductsByIds(productIds);
          if (active) mergeProducts(purchasedProducts);
        }
      })
      .catch(() => {
        if (active) {
          setPurchaseState({
            userId,
            productIds: [],
            error: 'Purchase history could not be loaded for recommendations.',
          });
        }
      });
    return () => {
      active = false;
    };
  }, [mergeProducts, userId]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refreshCatalog();
    } finally {
      setRefreshing(false);
    }
  }, [refreshCatalog]);

  return (
    <Screen
      edges={['top', 'left', 'right']}
      refreshing={refreshing}
      onRefresh={() => void handleRefresh()}
    >
      <PageHeader subtitle="Thoughtful things for everyday." />
      <HeroCarousel heroWidth={heroWidth} compact={compact} />
      <HomeSearchBar />

      <Link href="/discover" asChild>
        <Pressable
          accessibilityRole="button"
          style={StyleSheet.flatten([styles.finder, { backgroundColor: colors.paleGreen }])}
        >
          <View style={styles.finderCopy}>
            <Text style={[styles.finderKicker, { color: colors.green }]}>NOT SURE WHERE TO START?</Text>
            <Text style={[styles.finderTitle, { color: colors.ink }]}>A few questions. A good place to begin.</Text>
          </View>
          <Text style={[styles.finderArrow, { color: colors.green }]}>→</Text>
        </Pressable>
      </Link>

      <View style={styles.categoryHeading}>
        <Heading kicker="A LITTLE BIT OF EVERYTHING" title="Shop by feeling." />
      </View>
      <View style={styles.categories}>
        {categories.map((category, index) => {
          const categoryBg = colors.isDark
            ? [colors.paleGreen, colors.white, colors.paleGreen][index] ?? colors.paleGreen
            : [colors.paleGreen, '#F3EAE0', '#ECEAF3'][index] ?? colors.paleGreen;
          const borderColor = index === 1 && colors.isDark ? colors.line : 'transparent';
          return (
            <Link key={category} href={{ pathname: '/shop', params: { category } }} asChild>
              <Pressable style={StyleSheet.flatten([styles.categoryCard, { backgroundColor: categoryBg, borderWidth: 1, borderColor }])}>
                <View style={styles.categoryTop}>
                  <Text style={[styles.categoryIcon, { color: colors.green }]}>{['⌂', '◌', '✳'][index] ?? '✳'}</Text>
                  <Text style={[styles.categoryArrow, { color: colors.green }]}>↗</Text>
                </View>
                <Text style={[styles.categoryName, { color: colors.ink }]} numberOfLines={2}>{category}</Text>
              </Pressable>
            </Link>
          );
        })}
      </View>

      <CompareBanner />

      <View style={styles.featuredHeading}>
        <Heading kicker="THE GOOD STUFF" title="Little things, loved a lot." style={styles.featuredHeadingCopy} />
        <Link href="/shop" asChild>
          <Pressable accessibilityRole="button" style={styles.seeAll}>
            <Text style={[styles.seeAllText, { color: colors.green }]}>See all →</Text>
          </Pressable>
        </Link>
      </View>
      {products.length ? (
        <ProductGrid items={products.slice(0, 4)} showCompareBanner={false} />
      ) : catalogLoading ? (
        <ProductGridSkeleton cardWidth={cardWidth} count={4} />
      ) : (
        <View style={styles.catalogLoading}>
          <Text style={[styles.supportBody, { color: colors.muted }]}>The collection couldn’t load right now.</Text>
          <ActionButton title="Try again" onPress={() => void refreshCatalog()} secondary />
        </View>
      )}

      {recent.length ? (
        <View style={styles.recent}>
          <View style={styles.featuredHeading}>
            <Heading kicker="PICK UP WHERE YOU LEFT OFF" title="Still on your mind." style={styles.featuredHeadingCopy} />
            <Pressable accessibilityRole="button" onPress={clearRecentlyViewed} style={styles.seeAll}>
              <Text style={[styles.seeAllText, { color: colors.muted }]}>Clear</Text>
            </Pressable>
          </View>
          <ProductGrid items={recent} showCompareBanner={false} />
        </View>
      ) : null}

      {recommendations.length ? (
        <View style={styles.recommendations}>
          <Heading kicker="BASED ON YOUR GOOD FINDS" title="Picked for you." />
          <Text style={[styles.recommendationNote, { color: colors.muted }]}>
            {purchaseState?.userId === userId && purchaseState.error
              ? purchaseState.error
              : 'Inspired by your recent views, saved items, and order history.'}
          </Text>
          <ProductGrid items={recommendations} showCompareBanner={false} />
        </View>
      ) : null}

      <View style={[styles.promise, { backgroundColor: colors.paleGreen }]}>
        <Text style={[styles.promiseKicker, { color: colors.green }]}>A FEW GOOD REASONS</Text>
        <Text style={[styles.promiseTitle, { color: colors.ink }]}>Good for your everyday. Good for the bigger picture.</Text>
        <Text style={[styles.promiseText, { color: colors.muted }]}>
          We believe the things you live with should feel good, do good, and keep doing good long
          after the first hello.
        </Text>
        <Link href="/account" asChild>
          <Pressable style={StyleSheet.flatten([styles.promiseLink, { borderBottomColor: colors.green }])}>
            <Text style={[styles.promiseLinkText, { color: colors.green }]}>Our kind of good ↗</Text>
          </Pressable>
        </Link>
      </View>
      <View style={styles.support}>
        <Text style={[styles.supportTitle, { color: colors.ink }]}>Need a hand?</Text>
        <Text style={[styles.supportBody, { color: colors.muted }]}>We’re here to help you find your next favourite thing.</Text>
        <View style={styles.supportButton}>
          <ActionButton title="Contact the good people" onPress={() => router.push('/account')} secondary />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: {
    position: 'relative',
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#D9DDD1',
    marginBottom: 16,
  },
  heroImageFrame: { ...StyleSheet.absoluteFill },
  heroImage: { width: '100%', height: '100%' },
  heroOverlay: {
    minHeight: 330,
    justifyContent: 'flex-end',
    alignItems: 'flex-start',
    padding: 22,
    backgroundColor: 'rgba(20, 26, 21, 0.38)',
  },
  heroOverlayCompact: {
    minHeight: 290,
    padding: 18,
  },
  heroKicker: { color: theme.white, fontSize: 11, fontWeight: '700', letterSpacing: 1.2 },
  heroTitle: {
    maxWidth: 440,
    color: theme.white,
    fontFamily: serifFont,
    fontSize: 36,
    lineHeight: 41,
    letterSpacing: -1,
    marginTop: 8,
  },
  heroTitleCompact: {
    fontSize: 30,
    lineHeight: 35,
  },
  heroDescription: {
    maxWidth: 380,
    color: 'rgba(255, 255, 255, 0.94)',
    fontSize: 14,
    lineHeight: 20,
    marginTop: 8,
  },
  heroButton: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 16,
    marginTop: 16,
  },
  heroButtonText: { color: '#20231F', fontSize: 13, fontWeight: '700' },
  heroButtonArrow: { color: '#3D5946', fontSize: 16, marginLeft: 10 },
  heroDots: {
    position: 'absolute',
    bottom: 12,
    right: 18,
    flexDirection: 'row',
    gap: 6,
  },
  heroDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.45)',
  },
  heroDotActive: {
    width: 16,
    backgroundColor: '#FFFFFF',
  },
  suggestionBox: { borderWidth: 1, borderRadius: 12, marginBottom: 12, overflow: 'hidden' },
  suggestionRow: { minHeight: 42, justifyContent: 'center', paddingHorizontal: 14 },
  suggestionText: { fontSize: 13.5 },
  searchBox: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 14,
    paddingLeft: 14,
    paddingRight: 6,
    marginBottom: 10,
  },
  searchIcon: { fontSize: 21, marginRight: 8 },
  searchInput: { flex: 1, fontSize: 15, paddingVertical: 10 },
  searchAction: {
    minWidth: 48,
    minHeight: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    paddingHorizontal: 12,
  },
  searchActionText: { fontSize: 13, fontWeight: '700' },
  recentSearchWrap: { marginBottom: 12 },
  recentSearchRow: { gap: 8, paddingRight: 4 },
  recentSearchChip: {
    minHeight: 34,
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 17,
    paddingHorizontal: 12,
  },
  recentSearchText: { fontSize: 12, fontWeight: '600' },
  finder: {
    minHeight: 82,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginTop: 4,
    marginBottom: 26,
  },
  finderCopy: { flex: 1, paddingRight: 14 },
  finderKicker: { fontSize: 10.5, fontWeight: '700', letterSpacing: 1 },
  finderTitle: { fontFamily: serifFont, fontSize: 17, lineHeight: 22, marginTop: 5 },
  finderArrow: { fontSize: 20 },
  categoryHeading: { marginBottom: 0 },
  categories: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 22 },
  categoryCard: {
    minHeight: 90,
    flexGrow: 1,
    flexBasis: '30%',
    justifyContent: 'space-between',
    borderRadius: 15,
    padding: 12,
  },
  categoryTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  categoryIcon: { fontSize: 19 },
  categoryName: { fontFamily: serifFont, fontSize: 14, lineHeight: 18, marginTop: 10 },
  categoryArrow: { fontSize: 14 },
  featuredHeading: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  featuredHeadingCopy: { flex: 1, paddingRight: 10 },
  catalogLoading: { alignItems: 'center', gap: 12, paddingVertical: 25 },
  seeAll: { minHeight: 40, justifyContent: 'center', paddingTop: 12 },
  seeAllText: { fontSize: 13, fontWeight: '700' },
  recent: { marginTop: 26 },
  recommendations: { marginTop: 26 },
  recommendationNote: { fontSize: 13, lineHeight: 18, marginTop: -10, marginBottom: 14 },
  promise: {
    borderRadius: 18,
    padding: 20,
    marginTop: 26,
  },
  promiseKicker: { fontSize: 11, fontWeight: '700', letterSpacing: 1.2 },
  promiseTitle: { fontFamily: serifFont, fontSize: 22, lineHeight: 28, marginTop: 8 },
  promiseText: { fontSize: 14, lineHeight: 21, marginTop: 8 },
  promiseLink: {
    alignSelf: 'flex-start',
    minHeight: 40,
    justifyContent: 'center',
    borderBottomWidth: 1,
    marginTop: 12,
  },
  promiseLinkText: { fontSize: 13, fontWeight: '700' },
  support: { alignItems: 'center', paddingVertical: 28 },
  supportTitle: { fontFamily: serifFont, fontSize: 22 },
  supportBody: { fontSize: 14, lineHeight: 20, textAlign: 'center', marginVertical: 8 },
  supportButton: { width: '100%', marginTop: 6 },
});
