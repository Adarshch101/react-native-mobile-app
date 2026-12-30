import { Link, router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { CachedImage } from '../components/cached-image';
import { ActionButton, Heading, PageHeader, Screen, serifFont, theme } from '../components/store-ui';
import { formatMoney } from '../data/products';
import { useStore } from '../store/store-context';

export default function CompareScreen() {
  const { width } = useWindowDimensions();
  const cardWidth = Math.min(Math.max(width * 0.76, 230), 280);
  const { comparison, products, toggleCompare, addProduct } = useStore();
  const selectedProducts = comparison
    .map((productId) => products.find((product) => product.id === productId))
    .filter((product) => product !== undefined);

  return (
    <Screen>
      <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}>
        <Text style={styles.backText}>←  Back</Text>
      </Pressable>
      <PageHeader subtitle="A clearer look at your shortlisted finds." />
      <Heading
        kicker="SIDE BY SIDE"
        title="Compare the good stuff."
        description="Compare product details from the catalogue. Add up to three items."
      />
      {selectedProducts.length < 2 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>
            {selectedProducts.length ? 'Choose one more product.' : 'Nothing to compare yet.'}
          </Text>
          <Text style={styles.emptyText}>
            Add products to comparison from the shop cards, then come back here.
          </Text>
          <Link href="/shop" style={styles.shopLink}>Browse products →</Link>
        </View>
      ) : null}
      {selectedProducts.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.row}>
            {selectedProducts.map((product) => (
              <View key={product.id} style={[styles.card, { width: cardWidth }]}>
                <View style={styles.imageBox}>
                  <CachedImage
                    uri={product.image}
                    label={product.name}
                    style={styles.image}
                    imageWidth={480}
                  />
                </View>
                <Text style={styles.category}>{product.category.toUpperCase()}</Text>
                <Text style={styles.name} numberOfLines={2}>{product.name}</Text>
                <Text style={styles.price}>{formatMoney(product.price)}</Text>
                <Fact label="Rating" value={product.reviewCount
                  ? `${product.averageRating?.toFixed(1)} / 5 · ${product.reviewCount} verified reviews`
                  : 'No verified reviews yet'} />
                <Fact label="Materials" value={product.materials} />
                <Fact label="Colors" value={product.colors.join(', ') || 'Not specified'} />
                <Fact label="Availability" value={product.stockQuantity === null ||
                  product.stockQuantity === undefined
                  ? 'Stock not supplied'
                  : product.stockQuantity === 0
                    ? 'Out of stock'
                    : `${product.stockQuantity} in stock`} />
                <Fact label="Delivery" value={product.deliverySummary?.trim() || 'Not supplied'} />
                <Fact label="Returns" value={product.returnsSummary?.trim() || 'Not supplied'} />
                <View style={styles.cardAction}>
                  <ActionButton
                    title="Add to cart"
                    onPress={() => addProduct(product.id, product.colors[0] ?? 'Default')}
                    disabled={product.stockQuantity === 0}
                  />
                </View>
                <Pressable
                  accessibilityRole="link"
                  onPress={() => router.push({ pathname: '/product/[id]', params: { id: product.id } })}
                  style={styles.cardLink}
                >
                  <Text style={styles.detailsLink}>View details →</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => toggleCompare(product.id)}
                  style={styles.cardLink}
                >
                  <Text style={styles.remove}>Remove from comparison</Text>
                </Pressable>
              </View>
            ))}
          </View>
        </ScrollView>
      ) : null}
    </Screen>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.fact}>
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={styles.factValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  back: { alignSelf: 'flex-start', minHeight: 40, justifyContent: 'center', marginBottom: 4 },
  backText: { color: theme.green, fontSize: 14, fontWeight: '700' },
  empty: {
    alignItems: 'center',
    backgroundColor: theme.white,
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 16,
    padding: 24,
    marginBottom: 14,
  },
  emptyTitle: { color: theme.ink, fontFamily: serifFont, fontSize: 20, textAlign: 'center' },
  emptyText: { color: theme.muted, fontSize: 13, lineHeight: 19, textAlign: 'center', marginTop: 8 },
  shopLink: { color: theme.green, fontSize: 14, fontWeight: '700', marginTop: 14 },
  row: { flexDirection: 'row', gap: 12, paddingBottom: 12 },
  card: {
    backgroundColor: theme.white,
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 16,
    padding: 13,
  },
  imageBox: { width: '100%', height: 170, borderRadius: 11, overflow: 'hidden', backgroundColor: theme.paper },
  image: { width: '100%', height: '100%' },
  category: { color: theme.muted, fontSize: 10, fontWeight: '700', letterSpacing: 0.7, marginTop: 11 },
  name: { color: theme.ink, fontFamily: serifFont, fontSize: 18, lineHeight: 23, marginTop: 4 },
  price: { color: theme.ink, fontSize: 16, fontWeight: '700', marginTop: 5, marginBottom: 8 },
  fact: { borderTopWidth: 1, borderTopColor: theme.line, paddingVertical: 9 },
  factLabel: { color: theme.green, fontSize: 11, fontWeight: '700' },
  factValue: { color: theme.muted, fontSize: 12, lineHeight: 17, marginTop: 3 },
  cardAction: { marginTop: 8 },
  cardLink: { minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  detailsLink: { color: theme.green, fontSize: 13, fontWeight: '700' },
  remove: { color: theme.danger, fontSize: 12, fontWeight: '600' },
});
