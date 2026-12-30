import { Link, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatMoney } from '../../data/products';
import { ActionButton, EmptyState, formatDate, PageHeader, Screen, TextField, serifFont, theme } from '../../components/store-ui';
import { useAuth } from '../../auth/auth-context';
import { errorMessage } from '../../lib/error-message';
import { getOrder, requestOrderChange } from '../../services/orders-api';
import type { Order } from '../../store/commerce';

const milestones = ['Confirmed', 'Preparing', 'On the way', 'Delivered'];

export default function OrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const [loadedOrder, setOrder] = useState<Order | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [requestReason, setRequestReason] = useState('');
  const [requestError, setRequestError] = useState('');
  const [requestMessage, setRequestMessage] = useState('');
  const [requestBusy, setRequestBusy] = useState(false);
  const [now, setNow] = useState(0);

  useEffect(() => {
    if (!user || !id) return;
    let active = true;
    const requestKey = `${user.id}:${id}`;
    getOrder(id)
      .then((found) => {
        if (active) {
          setOrder(found);
          setError('');
          setLoadedKey(requestKey);
          setNow(Date.now());
        }
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(errorMessage(loadError, 'Could not load this order.'));
          setLoadedKey(requestKey);
        }
      });
    return () => {
      active = false;
    };
  }, [user, id]);

  const requestKey = user && id ? `${user.id}:${id}` : null;
  const loading = Boolean(requestKey && requestKey !== loadedKey);
  const visibleOrder = loadedKey === requestKey ? loadedOrder : null;

  if (!user) {
    return (
      <Screen>
        <EmptyState
          icon="▤"
          title="Sign in to view this order."
          description="Order details are only available to the account that placed the order."
          action={<Link href="/account" style={styles.backText}>Sign in →</Link>}
        />
      </Screen>
    );
  }

  if (loading) {
    return <Screen><Text style={styles.date}>Loading order…</Text></Screen>;
  }

  if (!visibleOrder) {
    return (
      <Screen>
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        <EmptyState
          icon="▤"
          title="We couldn’t find that order."
          description="It may have been cleared from this device."
          action={<ActionButton title="View all orders" onPress={() => router.replace('/orders')} />}
        />
      </Screen>
    );
  }

  const order = visibleOrder;
  const activeMilestone = milestones.indexOf(order.status);
  const existingCancellation = order.requests?.find((request) => request.type === 'cancellation');
  const existingReturn = order.requests?.find((request) => request.type === 'return');
  const deliveredAt = order.deliveredAt ? new Date(order.deliveredAt).getTime() : 0;
  const returnWindowOpen = Boolean(now && deliveredAt &&
    now - deliveredAt <= 30 * 24 * 60 * 60 * 1000 &&
    now >= deliveredAt);

  const submitOrderRequest = async (type: 'cancellation' | 'return') => {
    setRequestBusy(true);
    setRequestError('');
    setRequestMessage('');
    try {
      await requestOrderChange(order.id, type, requestReason);
      const refreshed = await getOrder(order.id);
      if (refreshed) {
        setOrder(refreshed);
        setNow(Date.now());
      }
      setRequestReason('');
      setRequestMessage('Your request was sent to the store for review.');
    } catch (requestFailure) {
      setRequestError(errorMessage(requestFailure, 'Could not send your order request.'));
    } finally {
      setRequestBusy(false);
    }
  };

  return (
    <Screen keyboardAware>
      <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}>
        <Text style={styles.backText}>←  Back</Text>
      </Pressable>
      <PageHeader subtitle="Order details" />
      <View style={styles.hero}>
        <View style={styles.checkBadge}>
          <Text style={styles.check}>{order.status === 'Cancelled' ? '×' : '✓'}</Text>
        </View>
        <Text style={styles.thanks}>Thanks, {order.address.fullName.split(' ')[0] || 'friend'}.</Text>
        <Text style={styles.confirmed}>
          {order.status === 'Cancelled' ? 'This order was cancelled.' : 'Your order is confirmed.'}
        </Text>
        <Text selectable style={styles.orderId}>{order.id}</Text>
        <Text style={styles.date}>Placed {formatDate(order.createdAt)}</Text>
      </View>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Order progress</Text>
        {order.status !== 'Cancelled' ? milestones.map((step, index) => (
          <View key={step} style={styles.milestone}>
            <View style={[styles.milestoneDot, index <= activeMilestone && styles.milestoneActive]} />
            <Text style={[styles.milestoneText, index <= activeMilestone && styles.milestoneTextActive]}>
              {step}
            </Text>
          </View>
        )) : null}
        <Text style={styles.demoNote}>
          Order details are stored in Supabase. Live carrier tracking is not connected.
        </Text>
      </View>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Your items</Text>
        {order.items.map((item) => (
          <View key={`${item.productId}:${item.color ?? ''}`} style={styles.lineItem}>
            <Text style={styles.itemName}>
              {item.quantity} × {item.name}{item.color ? ` · ${item.color}` : ''}
            </Text>
            <Text style={styles.itemPrice}>{formatMoney(item.quantity * item.price)}</Text>
          </View>
        ))}
        <View style={[styles.lineItem, styles.totalLine]}>
          <Text style={styles.totalLabel}>Subtotal</Text>
          <Text style={styles.itemPrice}>{formatMoney(order.subtotal)}</Text>
        </View>
        {order.discountAmount > 0 ? (
          <View style={styles.lineItem}>
            <Text style={styles.totalLabel}>Loyalty points ({order.pointsRedeemed.toLocaleString()})</Text>
            <Text style={styles.itemPrice}>− {formatMoney(order.discountAmount)}</Text>
          </View>
        ) : null}
        <View style={styles.lineItem}>
          <Text style={styles.totalLabel}>Order total</Text>
          <Text style={styles.orderTotalValue}>{formatMoney(order.subtotal - order.discountAmount)}</Text>
        </View>
      </View>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Delivering to</Text>
        <Text style={styles.addressName}>{order.address.fullName}</Text>
        <Text style={styles.addressText}>{order.address.street}</Text>
        <Text style={styles.addressText}>
          {order.address.city}, {order.address.region} {order.address.postalCode}
        </Text>
        <Text style={styles.addressText}>{order.address.email} · {order.address.phone}</Text>
      </View>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Need to change this order?</Text>
        {order.requests?.map((request) => (
          <View key={request.id} style={styles.requestRow}>
            <Text style={styles.requestTitle}>
              {request.type === 'cancellation' ? 'Cancellation' : 'Return'} request · {request.status}
            </Text>
            <Text style={styles.requestReason}>{request.reason}</Text>
            {request.adminNote ? <Text style={styles.requestReason}>Store note: {request.adminNote}</Text> : null}
          </View>
        ))}
        {order.status === 'Confirmed' || order.status === 'Preparing' ? (
          <>
            <TextField
              label="Reason"
              value={requestReason}
              onChangeText={setRequestReason}
              maxLength={2000}
              multiline
              placeholder="Tell us why you’d like to cancel…"
            />
            <ActionButton
              title={requestBusy ? 'Sending…' : existingCancellation ? 'Cancellation request submitted' : 'Request cancellation'}
              onPress={() => void submitOrderRequest('cancellation')}
              disabled={requestBusy || Boolean(existingCancellation) || !requestReason.trim()}
              secondary
            />
          </>
        ) : null}
        {order.status === 'Delivered' && returnWindowOpen ? (
          <>
            <TextField
              label="Reason"
              value={requestReason}
              onChangeText={setRequestReason}
              maxLength={2000}
              multiline
              placeholder="Tell us why you’d like to return this order…"
            />
            <ActionButton
              title={requestBusy ? 'Sending…' : existingReturn ? 'Return request submitted' : 'Request a return'}
              onPress={() => void submitOrderRequest('return')}
              disabled={requestBusy || Boolean(existingReturn) || !requestReason.trim()}
              secondary
            />
          </>
        ) : null}
        {order.status === 'Delivered' && !returnWindowOpen && !existingReturn ? (
          <Text style={styles.requestReason}>
            Return requests are available for 30 days from the recorded delivery date.
          </Text>
        ) : null}
        {requestError ? <Text accessibilityRole="alert" style={styles.error}>{requestError}</Text> : null}
        {requestMessage ? <Text style={styles.requestSuccess}>{requestMessage}</Text> : null}
        <Text style={styles.demoNote}>
          Requests need store approval. No payment refunds or carrier pickups are processed in this app.
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  back: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', marginBottom: 4 },
  backText: { color: theme.green, fontSize: 14, fontWeight: '700' },
  hero: { alignItems: 'center', backgroundColor: theme.paleGreen, borderRadius: 18, padding: 22, marginBottom: 14 },
  checkBadge: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: theme.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  check: { color: theme.white, fontSize: 24, fontWeight: '700' },
  thanks: { color: theme.ink, fontFamily: serifFont, fontSize: 24, marginTop: 12 },
  confirmed: { color: theme.muted, fontSize: 14, marginTop: 5 },
  orderId: { color: theme.green, fontSize: 12, fontWeight: '700', marginTop: 12, textAlign: 'center' },
  date: { color: theme.muted, fontSize: 12, marginTop: 4 },
  card: {
    backgroundColor: theme.white,
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
  },
  cardTitle: { color: theme.ink, fontFamily: serifFont, fontSize: 19, marginBottom: 12 },
  milestone: { flexDirection: 'row', alignItems: 'center', paddingVertical: 7 },
  milestoneDot: { width: 12, height: 12, borderWidth: 1.5, borderColor: theme.line, borderRadius: 6, marginRight: 10 },
  milestoneActive: { backgroundColor: theme.green, borderColor: theme.green },
  milestoneText: { color: theme.muted, fontSize: 13 },
  milestoneTextActive: { color: theme.ink, fontWeight: '700' },
  demoNote: { color: theme.muted, fontSize: 12, lineHeight: 18, marginTop: 10 },
  lineItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', paddingVertical: 8 },
  itemName: { flex: 1, color: theme.muted, fontSize: 13, lineHeight: 19, marginRight: 10 },
  itemPrice: { color: theme.ink, fontSize: 14, fontWeight: '700' },
  orderTotalValue: { color: theme.green, fontSize: 17, fontWeight: '700' },
  totalLine: { borderTopWidth: 1, borderTopColor: theme.line, marginTop: 5, paddingTop: 12 },
  totalLabel: { flex: 1, color: theme.ink, fontSize: 14, fontWeight: '700', marginRight: 10 },
  addressName: { color: theme.ink, fontSize: 14, fontWeight: '700', marginBottom: 4 },
  addressText: { color: theme.muted, fontSize: 13, lineHeight: 19 },
  error: { color: theme.danger, fontSize: 13, marginTop: 8, marginBottom: 8 },
  requestRow: { borderBottomWidth: 1, borderBottomColor: theme.line, paddingVertical: 10, marginBottom: 10 },
  requestTitle: { color: theme.ink, fontSize: 13, fontWeight: '700', textTransform: 'capitalize' },
  requestReason: { color: theme.muted, fontSize: 13, lineHeight: 19, marginTop: 4 },
  requestSuccess: { color: theme.green, fontSize: 13, marginTop: 8 },
});
