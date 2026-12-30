import { Link, router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { filterProducts, type Product } from '../data/products';
import { ActionButton, Heading, ProductGrid, Screen, getGridMetrics, serifFont } from '../components/store-ui';
import { ProductGridSkeleton } from '../components/skeleton';
import { useToast } from '../components/toast';
import { searchProducts } from '../services/products-api';
import { usePreferences } from '../store/preferences-context';
import { useStore } from '../store/store-context';

const budgetOptions = [
  { value: 'any', label: 'Any budget', max: null },
  { value: '25', label: 'Up to 25', max: 25 },
  { value: '50', label: 'Up to 50', max: 50 },
  { value: '100', label: 'Up to 100', max: 100 },
] as const;

const ratingOptions = [
  { value: null, label: 'Any rating' },
  { value: 4, label: '4+ stars' },
  { value: 3, label: '3+ stars' },
] as const;

export default function DiscoverScreen() {
  const { width } = useWindowDimensions();
  const { cardWidth } = getGridMetrics(width);
  const { colors, formatPrice } = usePreferences();
  const { showToast } = useToast();
  const { products, categories: catalogCategories, saveSearch, mergeProducts } = useStore();
  const categories = useMemo(
    () => ['All', ...new Set(catalogCategories.length ? catalogCategories : products.map((product) => product.category))],
    [catalogCategories, products],
  );
  const [category, setCategory] = useState('All');
  const [budget, setBudget] = useState<(typeof budgetOptions)[number]['value']>('any');
  const [onlyInStock, setOnlyInStock] = useState(false);
  const [minRating, setMinRating] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<Product[]>(products);
  const [usingFallback, setUsingFallback] = useState(false);
  const budgetOption = budgetOptions.find((option) => option.value === budget) ?? budgetOptions[0];

  useEffect(() => {
    let active = true;
    const load = async () => {
      await Promise.resolve();
      if (!active) return;
      setLoading(true);
      try {
        const page = await searchProducts({
          category,
          maxPrice: budgetOption.max,
          onlyInStock,
          minRating,
          sort: 'rating-high',
          limit: 24,
        });
        if (!active) return;
        setResults(page.products);
        setUsingFallback(false);
        mergeProducts(page.products);
      } catch {
        if (!active) return;
        setUsingFallback(true);
        setResults(
          filterProducts('', category, 'rating-high', products, budgetOption.max, onlyInStock, minRating),
        );
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [budgetOption.max, category, mergeProducts, minRating, onlyInStock, products]);

  const activeText = { color: colors.isDark ? '#141714' : '#FFFFFF' };

  const resetFilters = () => {
    setCategory('All');
    setBudget('any');
    setOnlyInStock(false);
    setMinRating(null);
  };

  return (
    <Screen>
      <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}>
        <Text style={[styles.backText, { color: colors.green }]}>←  Back</Text>
      </Pressable>
      <Heading
        kicker="A LITTLE HELP, JUST FOR YOU"
        title="Find your kind of good."
        description="Pick a category, budget, and preferences. We search the full collection for your best matches."
      />

      <View style={[styles.section, { backgroundColor: colors.white, borderColor: colors.line }]}>
        <Text style={[styles.sectionTitle, { color: colors.ink }]}>1. What are you shopping for?</Text>
        <View style={styles.chips}>
          {categories.map((item) => {
            const selected = category === item;
            return (
              <Pressable
                key={item}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => setCategory(item)}
                style={[
                  styles.chip,
                  { borderColor: colors.line, backgroundColor: colors.paper },
                  selected && { backgroundColor: colors.green, borderColor: colors.green },
                ]}
              >
                <Text style={[styles.chipText, { color: colors.muted }, selected && activeText]}>{item}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={[styles.section, { backgroundColor: colors.white, borderColor: colors.line }]}>
        <Text style={[styles.sectionTitle, { color: colors.ink }]}>2. What feels comfortable?</Text>
        <View style={styles.chips}>
          {budgetOptions.map((option) => {
            const selected = budget === option.value;
            return (
              <Pressable
                key={option.value}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => setBudget(option.value)}
                style={[
                  styles.chip,
                  { borderColor: colors.line, backgroundColor: colors.paper },
                  selected && { backgroundColor: colors.green, borderColor: colors.green },
                ]}
              >
                <Text style={[styles.chipText, { color: colors.muted }, selected && activeText]}>
                  {option.max === null ? option.label : `Up to ${formatPrice(option.max)}`}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={[styles.section, { backgroundColor: colors.white, borderColor: colors.line }]}>
        <Text style={[styles.sectionTitle, { color: colors.ink }]}>3. Fine-tune your picks</Text>
        <View style={styles.chips}>
          {ratingOptions.map((option) => {
            const selected = minRating === option.value;
            return (
              <Pressable
                key={option.label}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => setMinRating(option.value)}
                style={[
                  styles.chip,
                  { borderColor: colors.line, backgroundColor: colors.paper },
                  selected && { backgroundColor: colors.green, borderColor: colors.green },
                ]}
              >
                <Text style={[styles.chipText, { color: colors.muted }, selected && activeText]}>
                  {option.value ? `★ ${option.label}` : option.label}
                </Text>
              </Pressable>
            );
          })}
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: onlyInStock }}
            onPress={() => setOnlyInStock((v) => !v)}
            style={[
              styles.chip,
              { borderColor: colors.line, backgroundColor: colors.paper },
              onlyInStock && { backgroundColor: colors.green, borderColor: colors.green },
            ]}
          >
            <Text style={[styles.chipText, { color: colors.muted }, onlyInStock && activeText]}>
              {onlyInStock ? '✓ In stock only' : 'In stock only'}
            </Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.resultsHeading}>
        <View style={styles.resultsCopy}>
          <Text style={[styles.resultCount, { color: colors.ink }]}>
            {loading ? 'Searching…' : `${results.length} thoughtful ${results.length === 1 ? 'find' : 'finds'}`}
          </Text>
          <Text style={[styles.resultHint, { color: colors.muted }]}>
            {category === 'All' ? 'Across the collection' : category}
            {budgetOption.max === null ? '' : ` · up to ${formatPrice(budgetOption.max)}`}
            {usingFallback ? ' · cached results' : ''}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            saveSearch('', category, budgetOption.max, onlyInStock, 'rating-high', minRating);
            showToast('Saved to your searches.');
          }}
          style={styles.saveLinkBtn}
        >
          <Text style={[styles.shopLink, { color: colors.green }]}>＋ Save search</Text>
        </Pressable>
      </View>

      {loading ? (
        <ProductGridSkeleton cardWidth={cardWidth} count={4} />
      ) : results.length ? (
        <ProductGrid items={results} />
      ) : (
        <View style={[styles.empty, { backgroundColor: colors.white, borderColor: colors.line }]}>
          <Text style={[styles.emptyTitle, { color: colors.ink }]}>No matches at that combination.</Text>
          <Text style={[styles.emptyText, { color: colors.muted }]}>
            Try opening up your budget or clearing one of the filters.
          </Text>
          <View style={styles.emptyActions}>
            {budgetOption.max !== null ? (
              <ActionButton title="Remove budget limit" onPress={() => setBudget('any')} secondary />
            ) : null}
            <ActionButton title="Reset all filters" onPress={resetFilters} />
            <Link href="/shop" style={[styles.browseAll, { color: colors.green }]}>Browse full collection →</Link>
          </View>
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  back: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', marginBottom: 4 },
  backText: { fontSize: 14, fontWeight: '700' },
  section: { borderWidth: 1, borderRadius: 16, padding: 16, marginBottom: 12 },
  sectionTitle: { fontSize: 15, fontWeight: '700', marginBottom: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 40, justifyContent: 'center', borderWidth: 1, borderRadius: 20, paddingHorizontal: 14 },
  chipText: { fontSize: 13, fontWeight: '600' },
  resultsHeading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    marginTop: 12,
    marginBottom: 14,
  },
  resultsCopy: { flex: 1 },
  resultCount: { fontSize: 15, fontWeight: '700' },
  resultHint: { fontSize: 12, marginTop: 3 },
  saveLinkBtn: { minHeight: 36, justifyContent: 'center' },
  shopLink: { fontSize: 13, fontWeight: '700' },
  empty: { alignItems: 'center', padding: 26, borderWidth: 1, borderRadius: 16 },
  emptyTitle: { fontFamily: serifFont, fontSize: 20, textAlign: 'center' },
  emptyText: { fontSize: 13, lineHeight: 19, marginTop: 8, textAlign: 'center' },
  emptyActions: { width: '100%', gap: 10, marginTop: 16, alignItems: 'center' },
  browseAll: { fontSize: 13, fontWeight: '700', paddingVertical: 6 },
});
