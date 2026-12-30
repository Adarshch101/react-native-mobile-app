import { useEffect, useState } from 'react';
import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatMoney } from '../../data/products';
import { EmptyState, formatDate, Heading, PageHeader, Screen, theme } from '../../components/store-ui';
import { useAuth } from '../../auth/auth-context';
import { errorMessage } from '../../lib/error-message';
import { listOrders } from '../../services/orders-api';
import type { Order } from '../../store/commerce';

export default function OrdersScreen() {
  const { user } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersForUser, setOrdersForUser] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) return;
    let active = true;
    listOrders()
      .then((items) => {
        if (active) {
          setOrders(items);
          setOrdersForUser(user.id);
          setError('');
        }
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(errorMessage(loadError, 'Could not load your orders.'));
          setOrdersForUser(user.id);
        }
      });
    return () => {
      active = false;
    };
  }, [user]);

  const loading = Boolean(user && ordersForUser !== user.id);
  const visibleOrders = user && ordersForUser === user.id ? orders : [];

  return (
    <Screen edges={['top', 'left', 'right']}>
      <PageHeader subtitle="Your good things, from order to doorstep." />
      <Heading kicker="THE GOOD THINGS YOU PICKED" title="Your orders." />
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      {!user ? (
        <EmptyState
          icon="▤"
          title="Sign in to see your orders."
          description="Your order history is linked securely to your account."
          action={<Link href="/account" style={styles.emptyLink}>Sign in →</Link>}
        />
      ) : loading ? (
        <Text style={styles.note}>Loading your orders…</Text>
      ) : !visibleOrders.length ? (
        <EmptyState
          icon="▤"
          title="No orders yet."
          description="When you find something you love, your order details will live here."
          action={
            <Link href="/shop" style={styles.emptyLink}>
              Find a new favourite →
            </Link>
          }
        />
      ) : (
        <View style={styles.list}>
          {visibleOrders.map((order) => (
            <Link
              key={order.id}
              href={{ pathname: '/orders/[id]', params: { id: order.id } }}
              asChild
            >
              <Pressable accessibilityRole="button" style={styles.order}>
                <View style={styles.orderTop}>
                  <View style={styles.orderIdentity}>
                    <Text style={styles.orderId} numberOfLines={1}>{order.id}</Text>
                    <Text style={styles.date}>{formatDate(order.createdAt)}</Text>
                  </View>
                  <Text style={styles.status}>{order.status}</Text>
                </View>
                <Text style={styles.items} numberOfLines={2}>
                  {order.items.map((item) =>
                    `${item.quantity} × ${item.name}${item.color ? ` (${item.color})` : ''}`,
                  ).join(' · ')}
                </Text>
                <View style={styles.orderBottom}>
                  <Text style={styles.total}>{formatMoney(order.subtotal - order.discountAmount)}</Text>
                  <Text style={styles.view}>View order →</Text>
                </View>
              </Pressable>
            </Link>
          ))}
          <Text style={styles.note}>Order history is stored in your Supabase account.</Text>
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  emptyLink: { color: theme.green, fontSize: 14, fontWeight: '700', paddingVertical: 8 },
  list: { gap: 12 },
  order: {
    backgroundColor: theme.white,
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 15,
    padding: 16,
  },
  orderTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  orderIdentity: { flex: 1 },
  orderId: { color: theme.ink, fontSize: 13, fontWeight: '700' },
  date: { color: theme.muted, fontSize: 12, marginTop: 3 },
  status: {
    overflow: 'hidden',
    color: theme.green,
    backgroundColor: theme.paleGreen,
    fontSize: 11,
    fontWeight: '700',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  items: { color: theme.muted, fontSize: 13, lineHeight: 19, marginTop: 12 },
  orderBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14 },
  total: { color: theme.ink, fontSize: 15, fontWeight: '700' },
  view: { color: theme.green, fontSize: 13, fontWeight: '700' },
  note: { color: theme.muted, fontSize: 12, lineHeight: 18, marginTop: 8 },
  error: { color: theme.danger, backgroundColor: '#FFF0E8', borderRadius: 10, padding: 12, fontSize: 13, marginBottom: 12 },
});
