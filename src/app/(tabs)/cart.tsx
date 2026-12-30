import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CachedImage } from '../../components/cached-image';
import {
  EmptyState,
  Heading,
  PageHeader,
  Screen,
  serifFont,
} from '../../components/store-ui';
import { triggerHaptic } from '../../lib/haptics';
import { estimateOrderTotals, FREE_SHIPPING_THRESHOLD_USD } from '../../store/currency';
import { usePreferences } from '../../store/preferences-context';
import { useCart, useCatalog } from '../../store/store-context';
import { parseCartLineKey } from '../../store/commerce';

export default function CartScreen() {
  const { cart, changeQuantity, removeProduct, cartTotal, cartCount } = useCart();
  const { products } = useCatalog();
  const { colors, currency, formatPrice } = usePreferences();
  const items = Object.entries(cart)
    .map(([key, quantity]) => {
      const line = parseCartLineKey(key);
      return {
        key,
        color: line.color,
        product: products.find((item) => item.id === line.productId),
        quantity,
      };
    })
    .filter((entry) => entry.product);

  const estimate = estimateOrderTotals(cartTotal);
  const progress = Math.min(1, cartTotal / FREE_SHIPPING_THRESHOLD_USD);

  return (
    <Screen edges={['top', 'left', 'right']}>
      <PageHeader subtitle={`${cartCount} ${cartCount === 1 ? 'good find' : 'good finds'}`} />
      <Heading kicker="YOUR GOOD FINDS" title="Your cart." />
      {items.length === 0 ? (
        <EmptyState
          icon="◌"
          title="Your cart is taking it slow."
          description="Your next favourite thing is waiting to be found."
          action={
            <Link href="/shop" style={[styles.emptyLink, { color: colors.green }]}>
              Browse the collection →
            </Link>
          }
        />
      ) : (
        <>
          <View style={[styles.shippingBarCard, { backgroundColor: colors.paleGreen }]}>
            <Text style={[styles.shippingBarText, { color: colors.ink }]}>
              {estimate.qualifiesForFreeShipping
                ? '✓ You’ve unlocked free standard shipping!'
                : `Add ${formatPrice(estimate.amountToFreeShipping)} more for free standard shipping.`}
            </Text>
            <View style={[styles.progressTrack, { backgroundColor: colors.line }]}>
              <View
                style={[
                  styles.progressFill,
                  { backgroundColor: colors.green, width: `${Math.round(progress * 100)}%` },
                ]}
              />
            </View>
          </View>

          <View style={[styles.items, { backgroundColor: colors.white, borderColor: colors.line }]}>
            {items.map(({ key, color, product, quantity }, index) => {
              if (!product) return null;
              const availableStock = product.variants?.find((variant) => variant.color === color)?.stockQuantity
                ?? product.stockQuantity;
              const maxQty = availableStock !== undefined && availableStock !== null
                ? Math.min(50, availableStock)
                : 50;
              const exceedsStock = availableStock !== undefined && availableStock !== null && quantity > availableStock;
              const lowStock = availableStock !== undefined && availableStock !== null && availableStock > 0 && availableStock <= 5;
              return (
              <View
                key={key}
                style={[
                  styles.item,
                  { borderBottomColor: colors.line },
                  index === items.length - 1 && styles.itemLast,
                ]}
              >
                <Link href={{ pathname: '/product/[id]', params: { id: product.id } }} asChild>
                  <Pressable accessibilityRole="button" style={StyleSheet.flatten([styles.imageBox, { backgroundColor: colors.paper }])}>
                    <CachedImage
                      uri={product.image}
                      label={product.name}
                      style={styles.image}
                      imageWidth={100}
                      recyclingKey={product.id}
                    />
                  </Pressable>
                </Link>
                <View style={styles.details}>
                  <Text style={[styles.category, { color: colors.muted }]}>{product.category.toUpperCase()}</Text>
                  <Text style={[styles.name, { color: colors.ink }]} numberOfLines={2}>{product.name}</Text>
                  {color ? <Text style={[styles.variant, { color: colors.muted }]}>Color: {color}</Text> : null}
                  <Text style={[styles.price, { color: colors.ink }]}>{formatPrice(product.price)}</Text>
                  {availableStock === 0 ? (
                    <Text style={[styles.variant, { color: colors.danger, fontWeight: '600' }]}>Out of stock</Text>
                  ) : exceedsStock ? (
                    <Text style={[styles.variant, { color: colors.danger, fontWeight: '600' }]}>
                      Only {availableStock} left — reduce quantity before checkout
                    </Text>
                  ) : lowStock ? (
                    <Text style={[styles.variant, { color: colors.orange, fontWeight: '600' }]}>
                      Only {availableStock} left
                    </Text>
                  ) : null}
                  <View style={[styles.quantity, { borderColor: colors.line }]}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Remove one ${product.name}`}
                      hitSlop={4}
                      onPress={() => {
                        triggerHaptic('light');
                        changeQuantity(key, -1);
                      }}
                      style={styles.quantityButton}
                    >
                      <Text style={[styles.quantityText, { color: colors.ink }]}>−</Text>
                    </Pressable>
                    <Text style={[styles.quantityCount, { color: colors.ink }]}>{quantity}</Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Add one ${product.name}`}
                      accessibilityState={{ disabled: quantity >= maxQty }}
                      disabled={quantity >= maxQty}
                      hitSlop={4}
                      onPress={() => {
                        triggerHaptic('light');
                        changeQuantity(key, 1);
                      }}
                      style={[styles.quantityButton, quantity >= maxQty && styles.disabledButton]}
                    >
                      <Text style={[styles.quantityText, { color: colors.ink }]}>＋</Text>
                    </Pressable>
                  </View>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${product.name} from cart`}
                  hitSlop={4}
                  onPress={() => {
                    triggerHaptic('medium');
                    removeProduct(key);
                  }}
                  style={styles.remove}
                >
                  <Text style={[styles.removeText, { color: colors.muted }]}>×</Text>
                </Pressable>
              </View>
              );
            })}
          </View>
          <View style={[styles.summary, { backgroundColor: colors.white, borderColor: colors.line }]}>
            <View style={styles.summaryRow}>
              <Text style={[styles.summaryLabel, { color: colors.muted }]}>Subtotal</Text>
              <Text style={[styles.summaryValue, { color: colors.ink }]}>{formatPrice(estimate.subtotal)}</Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={[styles.summaryLabel, { color: colors.muted }]}>Estimated shipping</Text>
              <Text style={[styles.summaryValue, { color: estimate.shipping === 0 ? colors.green : colors.ink }]}>
                {estimate.shipping === 0 ? 'Free' : formatPrice(estimate.shipping)}
              </Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={[styles.summaryLabel, { color: colors.muted }]}>Estimated tax (8%)</Text>
              <Text style={[styles.summaryValue, { color: colors.ink }]}>{formatPrice(estimate.tax)}</Text>
            </View>
            <View style={[styles.summaryRow, styles.totalDivider, { borderTopColor: colors.line }]}>
              <Text style={[styles.subtotal, { color: colors.ink }]}>Estimated total</Text>
              <Text style={[styles.total, { color: colors.green }]}>{formatPrice(estimate.estimatedTotal)}</Text>
            </View>
            {currency !== 'USD' ? (
              <Text style={[styles.shipping, { color: colors.muted }]}>
                Display prices converted to {currency} using estimated rates. Checkout settles in USD.
              </Text>
            ) : (
              <Text style={[styles.shipping, { color: colors.muted }]}>
                Final shipping and taxes are confirmed at checkout.
              </Text>
            )}
            <Link href="/checkout" asChild>
              <Pressable accessibilityRole="button" style={StyleSheet.flatten([styles.checkout, { backgroundColor: colors.green }])}>
                <Text style={[styles.checkoutText, { color: colors.isDark ? '#141714' : '#FFFFFF' }]}>
                  Continue to delivery details
                </Text>
                <Text style={[styles.checkoutArrow, { color: colors.isDark ? '#141714' : '#FFFFFF' }]}>→</Text>
              </Pressable>
            </Link>
            <Text style={[styles.noPayment, { color: colors.muted }]}>No payment is collected in this demo app.</Text>
          </View>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  emptyLink: { fontSize: 14, fontWeight: '700', paddingVertical: 8 },
  shippingBarCard: { borderRadius: 14, padding: 14, marginBottom: 14 },
  shippingBarText: { fontSize: 13, fontWeight: '600', marginBottom: 8 },
  progressTrack: { height: 6, borderRadius: 3, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 3 },
  items: {
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 14,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderBottomWidth: 1,
    paddingVertical: 14,
  },
  itemLast: { borderBottomWidth: 0 },
  imageBox: {
    width: 80,
    height: 92,
    borderRadius: 10,
    overflow: 'hidden',
    marginRight: 12,
  },
  image: { width: '100%', height: '100%' },
  details: { flex: 1, paddingTop: 2, paddingRight: 4 },
  category: { fontSize: 10, fontWeight: '700', letterSpacing: 0.6 },
  name: { fontFamily: serifFont, fontSize: 15, lineHeight: 20, marginTop: 3 },
  variant: { fontSize: 12, marginTop: 3 },
  price: { fontSize: 14, fontWeight: '700', marginTop: 5 },
  quantity: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 10,
    marginTop: 10,
  },
  quantityButton: { minWidth: 38, minHeight: 36, alignItems: 'center', justifyContent: 'center' },
  quantityText: { fontSize: 17 },
  disabledButton: { opacity: 0.4 },
  quantityCount: { minWidth: 28, fontSize: 14, fontWeight: '600', textAlign: 'center' },
  remove: { minWidth: 40, minHeight: 40, alignItems: 'center', justifyContent: 'center', marginTop: -4, marginRight: -6 },
  removeText: { fontSize: 24, lineHeight: 26 },
  summary: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 18,
    marginTop: 16,
  },
  summaryRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  summaryLabel: { fontSize: 13.5 },
  summaryValue: { fontSize: 14, fontWeight: '600' },
  totalDivider: { borderTopWidth: 1, paddingTop: 12, marginTop: 4, marginBottom: 6 },
  subtotal: { fontFamily: serifFont, fontSize: 19 },
  total: { fontSize: 18, fontWeight: '700' },
  shipping: { fontSize: 12.5, lineHeight: 18, marginTop: 6 },
  checkout: {
    minHeight: 50,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 12,
    marginTop: 16,
    paddingHorizontal: 16,
  },
  checkoutText: { fontSize: 14, fontWeight: '700' },
  checkoutArrow: { fontSize: 16, marginLeft: 10 },
  noPayment: { fontSize: 12, textAlign: 'center', marginTop: 10 },
});
