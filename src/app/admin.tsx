import { Link, router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ActionButton, Heading, PageHeader, Screen, TextField, serifFont, theme } from '../components/store-ui';
import { errorMessage } from '../lib/error-message';
import { getDeliveryRange, updateDeliveryRange, type DeliveryRange } from '../services/addresses-api';
import {
  listVariantInventory,
  listProducts,
  setProductVariantInventory,
} from '../services/products-api';
import {
  listOrders,
  listAdminOrderRequests,
  reviewOrderRequest,
  updateOrderStatus,
  type AdminOrderRequest,
} from '../services/orders-api';
import { useAuth } from '../auth/auth-context';
import { useStore } from '../store/store-context';
import type { Order } from '../store/commerce';

type InventoryDraft = { color: string; quantity: string };

export default function AdminScreen() {
  const { user } = useAuth();
  const { refreshCatalog } = useStore();
  const isAdmin = Array.isArray(user?.app_metadata.roles) &&
    user.app_metadata.roles.includes('admin');
  const [products, setProducts] = useState<Awaited<ReturnType<typeof listProducts>>>([]);
  const [drafts, setDrafts] = useState<Record<string, InventoryDraft[]>>({});
  const [requests, setRequests] = useState<AdminOrderRequest[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [deliveryRange, setDeliveryRange] = useState<DeliveryRange>(null);
  const [minimumDays, setMinimumDays] = useState('');
  const [maximumDays, setMaximumDays] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [adminNotes, setAdminNotes] = useState<Record<string, string>>({});

  const reload = useCallback(async () => {
    try {
      const [loadedProducts, loadedInventory, loadedRequests, loadedOrders, range] = await Promise.all([
        listProducts(),
        listVariantInventory(),
        listAdminOrderRequests(),
        listOrders(),
        getDeliveryRange(),
      ]);
      setProducts(loadedProducts);
      setOrders(loadedOrders);
      setDrafts(Object.fromEntries(loadedProducts.map((product) => [
        product.id,
        loadedInventory
          .filter((variant) => variant.productId === product.id)
          .map((variant) => ({
            color: variant.color,
            quantity: variant.stockQuantity?.toString() ?? '',
          })),
      ])));
      setRequests(loadedRequests);
      setDeliveryRange(range);
      setMinimumDays(range?.minimum.toString() ?? '');
      setMaximumDays(range?.maximum.toString() ?? '');
    } catch (loadError) {
      setError(errorMessage(loadError, 'Could not load store administration data.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) return reload();
      return undefined;
    });
    return () => {
      cancelled = true;
    };
  }, [isAdmin, reload, user?.id]);

  const updateDraft = (productId: string, color: string, quantity: string) => {
    setDrafts((current) => ({
      ...current,
      [productId]: (current[productId] ?? []).map((variant) =>
        variant.color === color ? { ...variant, quantity } : variant,
      ),
    }));
  };

  const saveInventory = async (productId: string) => {
    const variants = drafts[productId] ?? [];
    if (!variants.length || variants.some((variant) =>
      !/^(0|[1-9]\d*)$/.test(variant.quantity) ||
      Number(variant.quantity) > 2147483647,
    )) {
      setError('Enter a whole-number stock count for every color before saving.');
      return;
    }
    setBusyKey(`inventory:${productId}`);
    setError('');
    setMessage('');
    try {
      await setProductVariantInventory(productId, variants.map((variant) => ({
        color: variant.color,
        stockQuantity: Number(variant.quantity),
      })));
      setMessage('Variant inventory saved.');
      await refreshCatalog();
    } catch (saveError) {
      setError(errorMessage(saveError, 'Could not update variant inventory.'));
    } finally {
      setBusyKey('');
    }
  };

  const saveDeliveryEstimate = async () => {
    const min = minimumDays.trim() === '' ? null : Number(minimumDays);
    const max = maximumDays.trim() === '' ? null : Number(maximumDays);
    if ((min === null) !== (max === null) ||
      (min !== null && (!Number.isInteger(min) || min < 0 || min > 365)) ||
      (max !== null && (!Number.isInteger(max) || max < 0 || max > 365)) ||
      (min !== null && max !== null && min > max)) {
      setError('Enter both delivery bounds as whole days from 0 to 365, or clear both.');
      return;
    }
    setBusyKey('delivery');
    setError('');
    setMessage('');
    try {
      await updateDeliveryRange(min, max);
      setDeliveryRange(min === null || max === null ? null : { minimum: min, maximum: max });
      setMessage('Delivery estimate settings saved.');
    } catch (saveError) {
      setError(errorMessage(saveError, 'Could not save the delivery estimate.'));
    } finally {
      setBusyKey('');
    }
  };

  const handleReview = async (request: AdminOrderRequest, decision: 'approved' | 'rejected') => {
    setBusyKey(`request:${request.id}`);
    setError('');
    setMessage('');
    try {
      await reviewOrderRequest(request.id, decision, adminNotes[request.id] ?? '');
      setRequests((current) => current.map((item) =>
        item.id === request.id
          ? { ...item, status: decision, adminNote: adminNotes[request.id]?.trim() || null }
          : item,
      ));
      setMessage(`Order request ${decision}.`);
    } catch (reviewError) {
      setError(errorMessage(reviewError, 'Could not review this order request.'));
    } finally {
      setBusyKey('');
    }
  };

  const handleStatusUpdate = async (
    orderId: string,
    status: 'processing' | 'shipped' | 'delivered' | 'cancelled',
  ) => {
    setBusyKey(`order:${orderId}`);
    setError('');
    setMessage('');
    try {
      await updateOrderStatus(orderId, status);
      setOrders(await listOrders());
      setMessage('Order status updated.');
    } catch (statusError) {
      setError(errorMessage(statusError, 'Could not update this order status.'));
    } finally {
      setBusyKey('');
    }
  };

  const nextStatuses: Record<Order['status'], { label: string; status: 'processing' | 'shipped' | 'delivered' | 'cancelled' }[]> = {
    Confirmed: [
      { label: 'Mark preparing', status: 'processing' },
      { label: 'Cancel order', status: 'cancelled' },
    ],
    Preparing: [
      { label: 'Mark shipped', status: 'shipped' },
      { label: 'Cancel order', status: 'cancelled' },
    ],
    'On the way': [{ label: 'Mark delivered', status: 'delivered' }],
    Delivered: [],
    Cancelled: [],
  };

  if (!user) {
    return (
      <Screen>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}>
          <Text style={styles.backText}>←  Back</Text>
        </Pressable>
        <PageHeader subtitle="Store management" />
        <Heading kicker="ADMIN" title="Sign in to continue." />
        <Link href="/account" style={styles.link}>Go to account →</Link>
      </Screen>
    );
  }

  if (!isAdmin) {
    return (
      <Screen>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}>
          <Text style={styles.backText}>←  Back</Text>
        </Pressable>
        <PageHeader subtitle="Store management" />
        <Heading kicker="ADMIN" title="Administrator access required." />
        <Text style={styles.help}>This account does not have the trusted admin role.</Text>
      </Screen>
    );
  }

  return (
    <Screen keyboardAware>
      <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}>
        <Text style={styles.backText}>←  Back</Text>
      </Pressable>
      <PageHeader subtitle="Inventory, delivery settings, and order requests." />
      <Heading kicker="STORE MANAGEMENT" title="Admin tools." />
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      {message ? <Text style={styles.success}>{message}</Text> : null}
      {loading ? <Text style={styles.help}>Loading store settings…</Text> : (
        <>
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Delivery estimate</Text>
            <Text style={styles.help}>
              This store-wide range is shown as an estimate, not live carrier tracking.
              Leave both blank to hide it at checkout.
            </Text>
            <View style={styles.days}>
              <View style={styles.dayField}>
                <TextField label="Min days" value={minimumDays} onChangeText={setMinimumDays} keyboardType="numeric" />
              </View>
              <View style={styles.dayField}>
                <TextField label="Max days" value={maximumDays} onChangeText={setMaximumDays} keyboardType="numeric" />
              </View>
            </View>
            <ActionButton
              title={busyKey === 'delivery' ? 'Saving…' : deliveryRange ? 'Save delivery estimate' : 'Configure delivery estimate'}
              onPress={() => void saveDeliveryEstimate()}
              disabled={Boolean(busyKey)}
            />
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Color inventory</Text>
            <Text style={styles.help}>
              Set a stock count for every color at once. Saving replaces any product-wide stock count with color-specific inventory.
            </Text>
            {products.map((product) => (
              <View key={product.id} style={styles.product}>
                <Text style={styles.productName}>{product.name}</Text>
                {(drafts[product.id] ?? []).map((variant) => (
                  <TextField
                    key={variant.color}
                    label={`${variant.color} stock`}
                    value={variant.quantity}
                    onChangeText={(value) => updateDraft(product.id, variant.color, value)}
                    keyboardType="numeric"
                  />
                ))}
                <ActionButton
                  title={busyKey === `inventory:${product.id}` ? 'Saving…' : 'Save color inventory'}
                  onPress={() => void saveInventory(product.id)}
                  disabled={Boolean(busyKey) || !(drafts[product.id]?.length)}
                  secondary
                />
              </View>
            ))}
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Order status</Text>
            {!orders.length ? <Text style={styles.help}>No orders have been placed yet.</Text> : null}
            {orders.map((order) => (
              <View key={order.id} style={styles.request}>
                <Text style={styles.requestTitle}>{order.status} · {order.id}</Text>
                <Text style={styles.help}>
                  {order.items.reduce((count, item) => count + item.quantity, 0)} items · {order.address.city}, {order.address.region}
                </Text>
                <View style={styles.reviewActions}>
                  {nextStatuses[order.status].map((next) => (
                    <Pressable
                      key={next.status}
                      accessibilityRole="button"
                      onPress={() => void handleStatusUpdate(order.id, next.status)}
                      disabled={Boolean(busyKey)}
                      style={next.status === 'cancelled' ? styles.reject : styles.approve}
                    >
                      <Text style={styles.actionText}>{next.label}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ))}
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Cancellation and return requests</Text>
            {!requests.length ? <Text style={styles.help}>No customer requests have been submitted.</Text> : null}
            {requests.map((request) => (
              <View key={request.id} style={styles.request}>
                <Text style={styles.requestTitle}>
                  {request.type === 'cancellation' ? 'Cancellation' : 'Return'} · {request.status}
                </Text>
                <Text style={styles.help}>Order {request.orderId} · {request.orderStatus} · Customer {request.customerId}</Text>
                <Text style={styles.reason}>{request.reason}</Text>
                <TextField
                  label="Note to customer (optional)"
                  value={adminNotes[request.id] ?? request.adminNote ?? ''}
                  onChangeText={(value) => setAdminNotes((current) => ({ ...current, [request.id]: value }))}
                  maxLength={500}
                />
                {request.status === 'pending' ? (
                  <View style={styles.reviewActions}>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => void handleReview(request, 'approved')}
                      disabled={Boolean(busyKey)}
                      style={styles.approve}
                    >
                      <Text style={styles.actionText}>Approve</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => void handleReview(request, 'rejected')}
                      disabled={Boolean(busyKey)}
                      style={styles.reject}
                    >
                      <Text style={styles.actionText}>Reject</Text>
                    </Pressable>
                  </View>
                ) : request.adminNote ? (
                  <Text style={styles.help}>Store note: {request.adminNote}</Text>
                ) : null}
              </View>
            ))}
          </View>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  back: { alignSelf: 'flex-start', minHeight: 40, justifyContent: 'center', marginBottom: 4 },
  backText: { color: theme.green, fontSize: 14, fontWeight: '700' },
  section: {
    backgroundColor: theme.white,
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
  },
  sectionTitle: { color: theme.ink, fontFamily: serifFont, fontSize: 19, marginBottom: 8 },
  help: { color: theme.muted, fontSize: 13, lineHeight: 19, marginBottom: 10 },
  days: { flexDirection: 'row', gap: 10 },
  dayField: { flex: 1 },
  product: { borderTopWidth: 1, borderTopColor: theme.line, paddingTop: 12, marginTop: 10 },
  productName: { color: theme.ink, fontSize: 14, fontWeight: '700', marginBottom: 8 },
  request: { borderTopWidth: 1, borderTopColor: theme.line, paddingTop: 12, marginTop: 10 },
  requestTitle: { color: theme.ink, fontSize: 14, fontWeight: '700', textTransform: 'capitalize', marginBottom: 4 },
  reason: { color: theme.ink, fontSize: 13, lineHeight: 19, marginVertical: 7 },
  reviewActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  approve: { flex: 1, minWidth: 120, minHeight: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.green, borderRadius: 10 },
  reject: { flex: 1, minWidth: 120, minHeight: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.danger, borderRadius: 10 },
  actionText: { color: theme.white, fontSize: 13, fontWeight: '700' },
  error: { color: theme.danger, backgroundColor: '#FFF0E8', borderRadius: 10, padding: 12, fontSize: 13, marginBottom: 12 },
  success: { color: theme.green, fontSize: 13, marginBottom: 10 },
  link: { color: theme.green, fontSize: 14, fontWeight: '700' },
});
