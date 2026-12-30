import { Link, router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { useStore } from '../../store/store-context';
import { useAuth } from '../../auth/auth-context';
import { getProductsByIds } from '../../services/products-api';
import { listOrders } from '../../services/orders-api';
import {
  ActionButton,
  Heading,
  PageHeader,
  ProductGrid,
  Screen,
  serifFont,
  theme,
} from '../../components/store-ui';
import { CachedImage } from '../../components/cached-image';
import { recommendProducts } from '../../data/products';
import { useScreenPerformance } from '../../lib/performance-monitor';

export default function HomeScreen() {
  const { width } = useWindowDimensions();
  const compact = width < 380;
  const [query, setQuery] = useState('');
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
    wishlist,
    categories: catalogCategories,
    catalogLoading,
    mergeProducts,
    refreshCatalog,
  } = useStore();
  const categories = catalogCategories.slice(0, 3);
  const recent = recentlyViewed
    .map((productId) => products.find((product) => product.id === productId))
    .filter((product) => product !== undefined)
    .slice(0, 4);
  const recommendations = useMemo(
    () => recommendProducts(products, {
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
    listOrders()
      .then(async (orders) => {
        if (!active) return;
        const productIds = [...new Set(orders.flatMap((order) =>
          order.items.map((item) => item.productId),
        ))];
        setPurchaseState({ userId, productIds, error: '' });
        if (productIds.length) {
          const purchasedProducts = await getProductsByIds(productIds);
          if (active) mergeProducts(purchasedProducts);
        }
      })
      .catch(() => {
        if (active) setPurchaseState({
          userId,
          productIds: [],
          error: 'Purchase history could not be loaded for recommendations.',
        });
      });
    return () => {
      active = false;
    };
  }, [mergeProducts, userId]);

  const submitSearch = () => {
    router.push({ pathname: '/shop', params: query.trim() ? { q: query.trim() } : {} });
  };

  return (
    <Screen edges={['top', 'left', 'right']}>
      <PageHeader subtitle="Thoughtful things for everyday." />
      <View style={styles.hero}>
        <CachedImage
          uri="https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?auto=format&fit=crop&w=1400&q=85"
          label="Calm, sunlit home interior"
          style={styles.heroImage}
          imageWidth={960}
        />
        <View style={[styles.heroOverlay, compact && styles.heroOverlayCompact]}>
          <Text style={styles.heroKicker}>LITTLE THINGS, BETTER MADE</Text>
          <Text style={[styles.heroTitle, compact && styles.heroTitleCompact]}>
            Make room for good things.
          </Text>
          <Text style={styles.heroDescription}>
            Thoughtful everyday essentials for a softer landing at home and wherever you go.
          </Text>
          <Link href="/shop" asChild>
            <Pressable style={styles.heroButton}>
              <Text style={styles.heroButtonText}>Explore the collection</Text>
              <Text style={styles.heroButtonArrow}>→</Text>
            </Pressable>
          </Link>
        </View>
      </View>

      <View style={styles.searchBox}>
        <Text style={styles.searchIcon}>⌕</Text>
        <TextInput
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={submitSearch}
          returnKeyType="search"
          placeholder="Find something lovely"
          placeholderTextColor="#8B8E86"
          accessibilityLabel="Search products"
          style={styles.searchInput}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Search products"
          onPress={submitSearch}
          style={styles.searchAction}
        >
          <Text style={styles.searchActionText}>Go</Text>
        </Pressable>
      </View>

      <Link href="/discover" asChild>
        <Pressable accessibilityRole="button" style={styles.finder}>
          <View style={styles.finderCopy}>
            <Text style={styles.finderKicker}>NOT SURE WHERE TO START?</Text>
            <Text style={styles.finderTitle}>A few questions. A good place to begin.</Text>
          </View>
          <Text style={styles.finderArrow}>→</Text>
        </Pressable>
      </Link>

      <View style={styles.categoryHeading}>
        <Heading kicker="A LITTLE BIT OF EVERYTHING" title="Shop by feeling." />
      </View>
      <View style={styles.categories}>
        {categories.map((category, index) => {
          const categoryStyle = index === 0
            ? styles.category0
            : index === 1
              ? styles.category1
              : styles.category2;
          return (
            <Link key={category} href={{ pathname: '/shop', params: { category } }} asChild>
              <Pressable style={StyleSheet.flatten([styles.categoryCard, categoryStyle])}>
                <View style={styles.categoryTop}>
                  <Text style={styles.categoryIcon}>{['⌂', '◌', '✳'][index] ?? '✳'}</Text>
                  <Text style={styles.categoryArrow}>↗</Text>
                </View>
                <Text style={styles.categoryName} numberOfLines={2}>{category}</Text>
              </Pressable>
            </Link>
          );
        })}
      </View>

      <View style={styles.featuredHeading}>
        <Heading kicker="THE GOOD STUFF" title="Little things, loved a lot." style={styles.featuredHeadingCopy} />
        <Link href="/shop" asChild>
          <Pressable accessibilityRole="button" style={styles.seeAll}>
            <Text style={styles.seeAllText}>See all →</Text>
          </Pressable>
        </Link>
      </View>
      {products.length ? (
        <ProductGrid items={products.slice(0, 4)} />
      ) : catalogLoading ? (
        <View style={styles.catalogLoading}>
          <ActivityIndicator color={theme.green} />
          <Text style={styles.supportBody}>Loading the collection…</Text>
        </View>
      ) : (
        <View style={styles.catalogLoading}>
          <Text style={styles.supportBody}>The collection couldn’t load right now.</Text>
          <ActionButton title="Try again" onPress={() => void refreshCatalog()} secondary />
        </View>
      )}

      {recent.length ? (
        <View style={styles.recent}>
          <Heading kicker="PICK UP WHERE YOU LEFT OFF" title="Still on your mind." />
          <ProductGrid items={recent} />
        </View>
      ) : null}

      {recommendations.length ? (
        <View style={styles.recommendations}>
          <Heading kicker="BASED ON YOUR GOOD FINDS" title="Picked for you." />
          <Text style={styles.recommendationNote}>
            {purchaseState?.userId === userId && purchaseState.error
              ? purchaseState.error
              : 'Inspired by your recent views, saved items, and order history.'}
          </Text>
          <ProductGrid items={recommendations} />
        </View>
      ) : null}

      <View style={styles.promise}>
        <Text style={styles.promiseKicker}>A FEW GOOD REASONS</Text>
        <Text style={styles.promiseTitle}>Good for your everyday. Good for the bigger picture.</Text>
        <Text style={styles.promiseText}>
          We believe the things you live with should feel good, do good, and keep doing good long
          after the first hello.
        </Text>
        <Link href="/account" asChild>
          <Pressable style={styles.promiseLink}>
            <Text style={styles.promiseLinkText}>Our kind of good ↗</Text>
          </Pressable>
        </Link>
      </View>
      <View style={styles.support}>
        <Text style={styles.supportTitle}>Need a hand?</Text>
        <Text style={styles.supportBody}>We’re here to help you find your next favourite thing.</Text>
        <View style={styles.supportButton}>
          <ActionButton title="Contact the good people" onPress={() => router.push('/account')} secondary />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: {
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#D9DDD1',
    marginBottom: 16,
  },
  heroImage: { ...StyleSheet.absoluteFill, width: '100%', height: '100%' },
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
    backgroundColor: theme.white,
    borderRadius: 12,
    paddingHorizontal: 16,
    marginTop: 16,
  },
  heroButtonText: { color: theme.ink, fontSize: 13, fontWeight: '700' },
  heroButtonArrow: { color: theme.green, fontSize: 16, marginLeft: 10 },
  searchBox: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.white,
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 14,
    paddingLeft: 14,
    paddingRight: 6,
    marginBottom: 18,
  },
  searchIcon: { color: theme.green, fontSize: 21, marginRight: 8 },
  searchInput: { flex: 1, color: theme.ink, fontSize: 15, paddingVertical: 10 },
  searchAction: {
    minWidth: 48,
    minHeight: 38,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.paleGreen,
    borderRadius: 10,
    paddingHorizontal: 12,
  },
  searchActionText: { color: theme.green, fontSize: 13, fontWeight: '700' },
  finder: {
    minHeight: 82,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.paleGreen,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 26,
  },
  finderCopy: { flex: 1, paddingRight: 14 },
  finderKicker: { color: theme.green, fontSize: 10.5, fontWeight: '700', letterSpacing: 1 },
  finderTitle: { color: theme.ink, fontFamily: serifFont, fontSize: 17, lineHeight: 22, marginTop: 5 },
  finderArrow: { color: theme.green, fontSize: 20 },
  categoryHeading: { marginBottom: 0 },
  categories: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 28 },
  categoryCard: {
    minHeight: 90,
    flexGrow: 1,
    flexBasis: '30%',
    justifyContent: 'space-between',
    borderRadius: 15,
    backgroundColor: '#E8ECE5',
    padding: 12,
  },
  categoryTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  category0: { backgroundColor: '#E8ECE5' },
  category1: { backgroundColor: '#F1E6D9' },
  category2: { backgroundColor: '#E8E7F0' },
  categoryIcon: { color: theme.green, fontSize: 19 },
  categoryName: { color: theme.ink, fontFamily: serifFont, fontSize: 14, lineHeight: 18, marginTop: 10 },
  categoryArrow: { color: theme.green, fontSize: 14 },
  featuredHeading: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  featuredHeadingCopy: { flex: 1, paddingRight: 10 },
  catalogLoading: { alignItems: 'center', gap: 12, paddingVertical: 25 },
  seeAll: { minHeight: 40, justifyContent: 'center', paddingTop: 12 },
  seeAllText: { color: theme.green, fontSize: 13, fontWeight: '700' },
  recent: { marginTop: 26 },
  recommendations: { marginTop: 26 },
  recommendationNote: { color: theme.muted, fontSize: 13, lineHeight: 18, marginTop: -10, marginBottom: 14 },
  promise: {
    backgroundColor: theme.paleGreen,
    borderRadius: 18,
    padding: 20,
    marginTop: 26,
  },
  promiseKicker: { color: theme.green, fontSize: 11, fontWeight: '700', letterSpacing: 1.2 },
  promiseTitle: { color: theme.ink, fontFamily: serifFont, fontSize: 22, lineHeight: 28, marginTop: 8 },
  promiseText: { color: theme.muted, fontSize: 14, lineHeight: 21, marginTop: 8 },
  promiseLink: {
    alignSelf: 'flex-start',
    minHeight: 40,
    justifyContent: 'center',
    borderBottomWidth: 1,
    borderBottomColor: theme.green,
    marginTop: 12,
  },
  promiseLinkText: { color: theme.green, fontSize: 13, fontWeight: '700' },
  support: { alignItems: 'center', paddingVertical: 28 },
  supportTitle: { color: theme.ink, fontFamily: serifFont, fontSize: 22 },
  supportBody: { color: theme.muted, fontSize: 14, lineHeight: 20, textAlign: 'center', marginVertical: 8 },
  supportButton: { width: '100%', marginTop: 6 },
});
