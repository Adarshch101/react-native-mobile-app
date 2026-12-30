import { useCallback, useEffect, useState } from 'react';
import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ActionButton, EmptyState, formatDate, Heading, PageHeader, Screen } from '../../components/store-ui';
import { OrderListSkeleton } from '../../components/skeleton';
import { useAuth } from '../../auth/auth-context';
import { usePreferences } from '../../store/preferences-context';
import { errorMessage } from '../../lib/error-message';
import { listOrders } from '../../services/orders-api';
import type { Order } from '../../store/commerce';

const ORDERS_PAGE_SIZE = 20;

export default function OrdersScreen() {
  const { user } = useAuth();
  const { colors, formatPrice } = usePreferences();
  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersForUser, setOrdersForUser] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const loadOrders = useCallback(async () => {
    if (!user) {
      setRefreshing(false);
      return;
    }
    try {
      const items = await listOrders(ORDERS_PAGE_SIZE, 0);
      setOrders(items);
      setHasMore(items.length === ORDERS_PAGE_SIZE);
      setOrdersForUser(user.id);
      setError('');
    } catch (loadError) {
      setError(errorMessage(loadError, 'Could not load your orders.'));
      setOrdersForUser(user.id);
    } finally {
      setRefreshing(false);
    }
  }, [user]);

  const loadMoreOrders = async () => {
    if (!user || loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const next = await listOrders(ORDERS_PAGE_SIZE, orders.length);
      setOrders((current) => {
        const seen = new Set(current.map((item) => item.id));
        return [...current, ...next.filter((item) => !seen.has(item.id))];
      });
      setHasMore(next.length === ORDERS_PAGE_SIZE);
      setError('');
    } catch (loadError) {
      setError(errorMessage(loadError, 'Could not load more orders.'));
    } finally {
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) return loadOrders();
      return undefined;
    });
    return () => {
      cancelled = true;
    };
  }, [loadOrders, user]);

  const loading = Boolean(user && ordersForUser !== user.id);
  const visibleOrders = user && ordersForUser === user.id ? orders : [];

  return (
    <Screen
      edges={['top', 'left', 'right']}
      refreshing={refreshing}
      onRefresh={() => {
        if (!user) return;
        setRefreshing(true);
        void loadOrders();
      }}
    >
      <PageHeader subtitle="Your good things, from order to doorstep." />
      <Heading kicker="THE GOOD THINGS YOU PICKED" title="Your orders." />
      {error ? (
        <Text
          accessibilityRole="alert"
          style={[styles.error, { color: colors.danger, backgroundColor: colors.dangerBg }]}
        >
          {error}
        </Text>
      ) : null}
      {!user ? (
        <EmptyState
          icon="▤"
          title="Sign in to see your orders."
          description="Your order history is linked securely to your account."
          action={<Link href="/account" style={[styles.emptyLink, { color: colors.green }]}>Sign in →</Link>}
        />
      ) : loading ? (
        <OrderListSkeleton count={3} />
      ) : !visibleOrders.length ? (
        <EmptyState
          icon="▤"
          title="No orders yet."
          description="When you find something you love, your order details will live here."
          action={
            <Link href="/shop" style={[styles.emptyLink, { color: colors.green }]}>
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
              <Pressable
                accessibilityRole="button"
                style={StyleSheet.flatten([styles.order, { backgroundColor: colors.white, borderColor: colors.line }])}
              >
                <View style={styles.orderTop}>
                  <View style={styles.orderIdentity}>
                    <Text style={[styles.orderId, { color: colors.ink }]} numberOfLines={1}>{order.id}</Text>
                    <Text style={[styles.date, { color: colors.muted }]}>{formatDate(order.createdAt)}</Text>
                  </View>
                  <Text style={[styles.status, { color: colors.green, backgroundColor: colors.paleGreen }]}>
                    {order.status}
                  </Text>
                </View>
                <Text style={[styles.items, { color: colors.muted }]} numberOfLines={2}>
                  {order.items.map((item) =>
                    `${item.quantity} × ${item.name}${item.color ? ` (${item.color})` : ''}`,
                  ).join(' · ')}
                </Text>
                <View style={styles.orderBottom}>
                  <Text style={[styles.total, { color: colors.ink }]}>
                    {formatPrice(
                      Math.max(
                        0,
                        order.subtotal - order.discountAmount - (order.promoDiscountAmount ?? 0),
                      ) + (order.shippingAmount ?? 0) + (order.taxAmount ?? 0),
                    )}
                  </Text>
                  <Text style={[styles.view, { color: colors.green }]}>View order →</Text>
                </View>
              </Pressable>
            </Link>
          ))}
          {hasMore ? (
            <ActionButton
              title={loadingMore ? 'Loading more…' : 'Load more orders'}
              onPress={() => void loadMoreOrders()}
              disabled={loadingMore}
              secondary
            />
          ) : null}
          <Text style={[styles.note, { color: colors.muted }]}>
            Order history is stored in your Supabase account. Pull down to refresh.
          </Text>
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  emptyLink: { fontSize: 14, fontWeight: '700', paddingVertical: 8 },
  list: { gap: 12 },
  order: {
    borderWidth: 1,
    borderRadius: 15,
    padding: 16,
  },
  orderTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  orderIdentity: { flex: 1 },
  orderId: { fontSize: 13, fontWeight: '700' },
  date: { fontSize: 12, marginTop: 3 },
  status: {
    overflow: 'hidden',
    fontSize: 11,
    fontWeight: '700',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  items: { fontSize: 13, lineHeight: 19, marginTop: 12 },
  orderBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14 },
  total: { fontSize: 15, fontWeight: '700' },
  view: { fontSize: 13, fontWeight: '700' },
  note: { fontSize: 12, lineHeight: 18, marginTop: 8 },
  error: { borderRadius: 10, padding: 12, fontSize: 13, marginBottom: 12 },
});
