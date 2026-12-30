import { Link, router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatMoney } from '../data/products';
import { Heading, ProductGrid, Screen, serifFont, theme } from '../components/store-ui';
import { useStore } from '../store/store-context';

const budgetOptions = [
  { value: 'any', label: 'Any budget', max: null },
  { value: '25', label: 'Up to $25', max: 25 },
  { value: '50', label: 'Up to $50', max: 50 },
  { value: '100', label: 'Up to $100', max: 100 },
] as const;

export default function DiscoverScreen() {
  const { products } = useStore();
  const categories = ['All', ...new Set(products.map((product) => product.category))];
  const [category, setCategory] = useState('All');
  const [budget, setBudget] = useState<(typeof budgetOptions)[number]['value']>('any');
  const budgetOption = budgetOptions.find((option) => option.value === budget) ?? budgetOptions[0];
  const suggestions = useMemo(
    () => products.filter((product) =>
      (category === 'All' || product.category === category) &&
      (budgetOption.max === null || product.price <= budgetOption.max),
    ),
    [budgetOption.max, category, products],
  );

  return (
    <Screen>
      <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}>
        <Text style={styles.backText}>←  Back</Text>
      </Pressable>
      <Heading
        kicker="A LITTLE HELP, JUST FOR YOU"
        title="Find your kind of good."
        description="Choose what you’re browsing for and a comfortable budget. We’ll only recommend products from the current collection."
      />

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>1. What are you shopping for?</Text>
        <View style={styles.chips}>
          {categories.map((item) => (
            <Pressable
              key={item}
              accessibilityRole="button"
              accessibilityState={{ selected: category === item }}
              onPress={() => setCategory(item)}
              style={[styles.chip, category === item && styles.chipSelected]}
            >
              <Text style={[styles.chipText, category === item && styles.chipTextSelected]}>{item}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>2. What feels comfortable?</Text>
        <View style={styles.chips}>
          {budgetOptions.map((option) => (
            <Pressable
              key={option.value}
              accessibilityRole="button"
              accessibilityState={{ selected: budget === option.value }}
              onPress={() => setBudget(option.value)}
              style={[styles.chip, budget === option.value && styles.chipSelected]}
            >
              <Text style={[styles.chipText, budget === option.value && styles.chipTextSelected]}>
                {option.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={styles.resultsHeading}>
        <View style={styles.resultsCopy}>
          <Text style={styles.resultCount}>{suggestions.length} thoughtful {suggestions.length === 1 ? 'find' : 'finds'}</Text>
          <Text style={styles.resultHint}>
            {category === 'All' ? 'Across the collection' : category}
            {budgetOption.max === null ? '' : ` · up to ${formatMoney(budgetOption.max)}`}
          </Text>
        </View>
        <Link href="/shop" style={styles.shopLink}>Browse all →</Link>
      </View>
      {suggestions.length ? (
        <ProductGrid items={suggestions} />
      ) : (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>No matches at that combination.</Text>
          <Text style={styles.emptyText}>Try a different category or open up your budget.</Text>
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  back: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', marginBottom: 4 },
  backText: { color: theme.green, fontSize: 14, fontWeight: '700' },
  section: {
    backgroundColor: theme.white,
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
  },
  sectionTitle: { color: theme.ink, fontSize: 15, fontWeight: '700', marginBottom: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 40,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 20,
    paddingHorizontal: 14,
  },
  chipSelected: { backgroundColor: theme.green, borderColor: theme.green },
  chipText: { color: theme.muted, fontSize: 13, fontWeight: '600' },
  chipTextSelected: { color: theme.white },
  resultsHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginTop: 12, marginBottom: 14 },
  resultsCopy: { flex: 1 },
  resultCount: { color: theme.ink, fontSize: 15, fontWeight: '700' },
  resultHint: { color: theme.muted, fontSize: 12, marginTop: 3 },
  shopLink: { color: theme.green, fontSize: 13, fontWeight: '700' },
  empty: {
    alignItems: 'center',
    padding: 30,
    backgroundColor: theme.white,
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 16,
  },
  emptyTitle: { color: theme.ink, fontFamily: serifFont, fontSize: 20, textAlign: 'center' },
  emptyText: { color: theme.muted, fontSize: 13, lineHeight: 19, marginTop: 8, textAlign: 'center' },
});
