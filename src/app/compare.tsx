import { Link, router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { CachedImage } from '../components/cached-image';
import { ActionButton, Heading, PageHeader, Screen, serifFont } from '../components/store-ui';
import { useToast } from '../components/toast';
import { triggerHaptic } from '../lib/haptics';
import { usePreferences } from '../store/preferences-context';
import { useStore } from '../store/store-context';

export default function CompareScreen() {
  const { width } = useWindowDimensions();
  const cardWidth = Math.min(Math.max(width * 0.76, 235), 285);
  const { colors, formatPrice } = usePreferences();
  const { showToast } = useToast();
  const { comparison, products, toggleCompare, addProduct } = useStore();
  const [differencesOnly, setDifferencesOnly] = useState(false);

  const selectedProducts = useMemo(
    () =>
      comparison
        .map((productId) => products.find((product) => product.id === productId))
        .filter((product) => product !== undefined),
    [comparison, products],
  );

  const lowestPrice = selectedProducts.length >= 2
    ? Math.min(...selectedProducts.map((p) => p.price))
    : null;
  const highestRating = selectedProducts.length >= 2
    ? Math.max(...selectedProducts.map((p) => p.averageRating ?? 0))
    : null;

  const specRows = useMemo(() => {
    const definitions = [
      {
        label: 'Rating',
        getValue: (p: (typeof selectedProducts)[number]) =>
          p.reviewCount
            ? `${p.averageRating?.toFixed(1)} / 5 · ${p.reviewCount} reviews`
            : 'No verified reviews yet',
      },
      { label: 'Materials', getValue: (p: (typeof selectedProducts)[number]) => p.materials },
      { label: 'Colors', getValue: (p: (typeof selectedProducts)[number]) => p.colors.join(', ') || 'Not specified' },
      { label: 'Maker', getValue: (p: (typeof selectedProducts)[number]) => p.maker?.trim() || 'Not supplied' },
      { label: 'Origin', getValue: (p: (typeof selectedProducts)[number]) => p.origin?.trim() || 'Not supplied' },
      { label: 'Dimensions', getValue: (p: (typeof selectedProducts)[number]) => p.dimensions?.trim() || 'Not supplied' },
      { label: 'Care', getValue: (p: (typeof selectedProducts)[number]) => p.care?.trim() || 'Not supplied' },
      { label: 'Impact', getValue: (p: (typeof selectedProducts)[number]) => p.impactClaim?.trim() || 'Not supplied' },
      {
        label: 'Availability',
        getValue: (p: (typeof selectedProducts)[number]) =>
          p.stockQuantity === null || p.stockQuantity === undefined
            ? 'Stock not supplied'
            : p.stockQuantity === 0
              ? 'Out of stock'
              : `${p.stockQuantity} in stock`,
      },
      { label: 'Delivery', getValue: (p: (typeof selectedProducts)[number]) => p.deliverySummary?.trim() || 'Not supplied' },
      { label: 'Returns', getValue: (p: (typeof selectedProducts)[number]) => p.returnsSummary?.trim() || 'Not supplied' },
    ];
    if (!differencesOnly || selectedProducts.length < 2) return definitions;
    return definitions.filter((def) => {
      const unique = new Set(selectedProducts.map((p) => def.getValue(p)));
      return unique.size > 1;
    });
  }, [differencesOnly, selectedProducts]);

  const clearAll = () => {
    selectedProducts.forEach((p) => toggleCompare(p.id));
    showToast('Comparison cleared.');
  };

  return (
    <Screen>
      <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}>
        <Text style={[styles.backText, { color: colors.green }]}>←  Back</Text>
      </Pressable>
      <PageHeader subtitle="A clearer look at your shortlisted finds." />
      <Heading
        kicker="SIDE BY SIDE"
        title="Compare the good stuff."
        description="Compare specs, ratings, and sourcing side by side. Add up to three items."
      />

      {selectedProducts.length >= 2 ? (
        <View style={styles.toolbar}>
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: differencesOnly }}
            onPress={() => setDifferencesOnly((v) => !v)}
            style={[
              styles.toolChip,
              { borderColor: colors.line, backgroundColor: colors.white },
              differencesOnly && { backgroundColor: colors.green, borderColor: colors.green },
            ]}
          >
            <Text
              style={[
                styles.toolChipText,
                { color: colors.ink },
                differencesOnly && { color: colors.isDark ? '#141714' : '#FFFFFF' },
              ]}
            >
              {differencesOnly ? '✓ Differences only' : 'Differences only'}
            </Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={clearAll} style={styles.clearBtn}>
            <Text style={[styles.clearText, { color: colors.danger }]}>Clear all</Text>
          </Pressable>
        </View>
      ) : null}

      {selectedProducts.length < 2 ? (
        <View style={[styles.empty, { backgroundColor: colors.white, borderColor: colors.line }]}>
          <Text style={[styles.emptyTitle, { color: colors.ink }]}>
            {selectedProducts.length ? 'Choose one more product.' : 'Nothing to compare yet.'}
          </Text>
          <Text style={[styles.emptyText, { color: colors.muted }]}>
            Add products to comparison from the shop cards, then come back here.
          </Text>
          <Link href="/shop" style={[styles.shopLink, { color: colors.green }]}>Browse products →</Link>
        </View>
      ) : null}

      {selectedProducts.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.row}>
            {selectedProducts.map((product) => {
              const isBestPrice = lowestPrice !== null && product.price === lowestPrice && selectedProducts.some((p) => p.price !== lowestPrice);
              const isTopRated = highestRating !== null && highestRating > 0 && (product.averageRating ?? 0) === highestRating && selectedProducts.some((p) => (p.averageRating ?? 0) !== highestRating);
              return (
                <View
                  key={product.id}
                  style={[styles.card, { width: cardWidth, backgroundColor: colors.white, borderColor: colors.line }]}
                >
                  <View style={[styles.imageBox, { backgroundColor: colors.paper }]}>
                    <CachedImage
                      uri={product.image}
                      label={product.name}
                      style={styles.image}
                      imageWidth={Math.round(cardWidth)}
                      recyclingKey={product.id}
                    />
                  </View>
                  <View style={styles.winnerRow}>
                    {isBestPrice ? (
                      <Text style={[styles.winnerBadge, { backgroundColor: colors.paleGreen, color: colors.green }]}>
                        Lowest price
                      </Text>
                    ) : null}
                    {isTopRated ? (
                      <Text style={[styles.winnerBadge, { backgroundColor: colors.paleGreen, color: colors.orange }]}>
                        ★ Highest rated
                      </Text>
                    ) : null}
                  </View>
                  <Text style={[styles.category, { color: colors.muted }]}>{product.category.toUpperCase()}</Text>
                  <Text style={[styles.name, { color: colors.ink }]} numberOfLines={2}>{product.name}</Text>
                  <Text style={[styles.price, { color: colors.ink }]}>{formatPrice(product.price)}</Text>
                  {specRows.map((row) => (
                    <View key={row.label} style={[styles.fact, { borderTopColor: colors.line }]}>
                      <Text style={[styles.factLabel, { color: colors.green }]}>{row.label}</Text>
                      <Text style={[styles.factValue, { color: colors.muted }]}>{row.getValue(product)}</Text>
                    </View>
                  ))}
                  <View style={styles.cardAction}>
                    <ActionButton
                      title="Add to cart"
                      onPress={() => {
                        triggerHaptic('success');
                        addProduct(product.id, product.colors[0] ?? 'Default');
                        showToast({
                          message: `Added ${product.name} to cart.`,
                          actionLabel: 'View cart',
                          onAction: () => router.push('/cart'),
                        });
                      }}
                      disabled={product.stockQuantity === 0}
                    />
                  </View>
                  <Pressable
                    accessibilityRole="link"
                    onPress={() => router.push({ pathname: '/product/[id]', params: { id: product.id } })}
                    style={styles.cardLink}
                  >
                    <Text style={[styles.detailsLink, { color: colors.green }]}>View details →</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => toggleCompare(product.id)}
                    style={styles.cardLink}
                  >
                    <Text style={[styles.remove, { color: colors.danger }]}>Remove from comparison</Text>
                  </Pressable>
                </View>
              );
            })}
          </View>
        </ScrollView>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  back: { alignSelf: 'flex-start', minHeight: 40, justifyContent: 'center', marginBottom: 4 },
  backText: { fontSize: 14, fontWeight: '700' },
  toolbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  toolChip: { minHeight: 36, justifyContent: 'center', borderWidth: 1, borderRadius: 18, paddingHorizontal: 14 },
  toolChipText: { fontSize: 12.5, fontWeight: '700' },
  clearBtn: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 6 },
  clearText: { fontSize: 13, fontWeight: '700' },
  empty: { alignItems: 'center', borderWidth: 1, borderRadius: 16, padding: 24, marginBottom: 14 },
  emptyTitle: { fontFamily: serifFont, fontSize: 20, textAlign: 'center' },
  emptyText: { fontSize: 13, lineHeight: 19, textAlign: 'center', marginTop: 8 },
  shopLink: { fontSize: 14, fontWeight: '700', marginTop: 14 },
  row: { flexDirection: 'row', gap: 12, paddingBottom: 12 },
  card: { borderWidth: 1, borderRadius: 16, padding: 13 },
  imageBox: { width: '100%', height: 170, borderRadius: 11, overflow: 'hidden' },
  image: { width: '100%', height: '100%' },
  winnerRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8, minHeight: 20 },
  winnerBadge: { fontSize: 10.5, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, overflow: 'hidden' },
  category: { fontSize: 10, fontWeight: '700', letterSpacing: 0.7, marginTop: 6 },
  name: { fontFamily: serifFont, fontSize: 18, lineHeight: 23, marginTop: 4 },
  price: { fontSize: 16, fontWeight: '700', marginTop: 5, marginBottom: 8 },
  fact: { borderTopWidth: 1, paddingVertical: 9 },
  factLabel: { fontSize: 11, fontWeight: '700' },
  factValue: { fontSize: 12, lineHeight: 17, marginTop: 3 },
  cardAction: { marginTop: 8 },
  cardLink: { minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  detailsLink: { fontSize: 13, fontWeight: '700' },
  remove: { fontSize: 12, fontWeight: '600' },
});
