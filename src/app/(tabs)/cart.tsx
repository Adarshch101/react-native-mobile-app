import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatMoney } from '../../data/products';
import { CachedImage } from '../../components/cached-image';
import {
  EmptyState,
  Heading,
  PageHeader,
  Screen,
  serifFont,
  theme,
} from '../../components/store-ui';
import { useStore } from '../../store/store-context';
import { parseCartLineKey } from '../../store/commerce';

export default function CartScreen() {
  const { cart, products, changeQuantity, removeProduct, cartTotal, cartCount } = useStore();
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
            <Link href="/shop" style={styles.emptyLink}>
              Browse the collection →
            </Link>
          }
        />
      ) : (
        <>
          <View style={styles.items}>
            {items.map(({ key, color, product, quantity }, index) => product && (
              <View
                key={key}
                style={[styles.item, index === items.length - 1 && styles.itemLast]}
              >
                <Link href={{ pathname: '/product/[id]', params: { id: product.id } }} asChild>
                  <Pressable accessibilityRole="button" style={styles.imageBox}>
                    <CachedImage uri={product.image} label={product.name} style={styles.image} imageWidth={200} />
                  </Pressable>
                </Link>
                <View style={styles.details}>
                  <Text style={styles.category}>{product.category.toUpperCase()}</Text>
                  <Text style={styles.name} numberOfLines={2}>{product.name}</Text>
                  {color ? <Text style={styles.variant}>Color: {color}</Text> : null}
                  <Text style={styles.price}>{formatMoney(product.price)}</Text>
                  <View style={styles.quantity}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Remove one ${product.name}`}
                      hitSlop={4}
                      onPress={() => changeQuantity(key, -1)}
                      style={styles.quantityButton}
                    >
                      <Text style={styles.quantityText}>−</Text>
                    </Pressable>
                    <Text style={styles.quantityCount}>{quantity}</Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Add one ${product.name}`}
                      accessibilityState={{ disabled: quantity >= 50 }}
                      disabled={quantity >= 50}
                      hitSlop={4}
                      onPress={() => changeQuantity(key, 1)}
                      style={[styles.quantityButton, quantity >= 50 && styles.disabledButton]}
                    >
                      <Text style={styles.quantityText}>＋</Text>
                    </Pressable>
                  </View>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${product.name} from cart`}
                  hitSlop={4}
                  onPress={() => removeProduct(key)}
                  style={styles.remove}
                >
                  <Text style={styles.removeText}>×</Text>
                </Pressable>
              </View>
            ))}
          </View>
          <View style={styles.summary}>
            <View style={styles.summaryRow}>
              <Text style={styles.subtotal}>Subtotal</Text>
              <Text style={styles.total}>{formatMoney(cartTotal)}</Text>
            </View>
            <Text style={styles.shipping}>Shipping and taxes are confirmed with your order details.</Text>
            <Link href="/checkout" asChild>
              <Pressable accessibilityRole="button" style={styles.checkout}>
                <Text style={styles.checkoutText}>Continue to delivery details</Text>
                <Text style={styles.checkoutArrow}>→</Text>
              </Pressable>
            </Link>
            <Text style={styles.noPayment}>No payment is collected in this demo app.</Text>
          </View>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  emptyLink: { color: theme.green, fontSize: 14, fontWeight: '700', paddingVertical: 8 },
  items: {
    backgroundColor: theme.white,
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 16,
    paddingHorizontal: 14,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderBottomWidth: 1,
    borderBottomColor: theme.line,
    paddingVertical: 14,
  },
  itemLast: { borderBottomWidth: 0 },
  imageBox: {
    width: 80,
    height: 92,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: theme.paper,
    marginRight: 12,
  },
  image: { width: '100%', height: '100%' },
  details: { flex: 1, paddingTop: 2, paddingRight: 4 },
  category: { color: theme.muted, fontSize: 10, fontWeight: '700', letterSpacing: 0.6 },
  name: { color: theme.ink, fontFamily: serifFont, fontSize: 15, lineHeight: 20, marginTop: 3 },
  variant: { color: theme.muted, fontSize: 12, marginTop: 3 },
  price: { color: theme.ink, fontSize: 14, fontWeight: '700', marginTop: 5 },
  quantity: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 10,
    marginTop: 10,
  },
  quantityButton: { minWidth: 38, minHeight: 36, alignItems: 'center', justifyContent: 'center' },
  quantityText: { color: theme.ink, fontSize: 17 },
  disabledButton: { opacity: 0.4 },
  quantityCount: { minWidth: 28, color: theme.ink, fontSize: 14, fontWeight: '600', textAlign: 'center' },
  remove: { minWidth: 40, minHeight: 40, alignItems: 'center', justifyContent: 'center', marginTop: -4, marginRight: -6 },
  removeText: { color: theme.muted, fontSize: 24, lineHeight: 26 },
  summary: {
    backgroundColor: theme.white,
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 16,
    padding: 18,
    marginTop: 16,
  },
  summaryRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  subtotal: { color: theme.ink, fontFamily: serifFont, fontSize: 19 },
  total: { color: theme.ink, fontSize: 17, fontWeight: '700' },
  shipping: { color: theme.muted, fontSize: 13, lineHeight: 18, marginTop: 6 },
  checkout: {
    minHeight: 50,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: theme.green,
    borderRadius: 12,
    marginTop: 16,
    paddingHorizontal: 16,
  },
  checkoutText: { color: theme.white, fontSize: 14, fontWeight: '700' },
  checkoutArrow: { color: theme.white, fontSize: 16, marginLeft: 10 },
  noPayment: { color: theme.muted, fontSize: 12, textAlign: 'center', marginTop: 10 },
});
