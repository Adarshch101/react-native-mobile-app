import { Link, router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import * as Linking from 'expo-linking';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ActionButton, EmptyState, formatDate, PageHeader, Screen, TextField, serifFont } from '../../components/store-ui';
import { useToast } from '../../components/toast';
import { useAuth } from '../../auth/auth-context';
import { usePreferences } from '../../store/preferences-context';
import { useStore } from '../../store/store-context';
import { errorMessage } from '../../lib/error-message';
import { triggerHaptic } from '../../lib/haptics';
import { getOrder, requestOrderChange } from '../../services/orders-api';
import { getLoyaltySummary } from '../../services/loyalty-api';
import type { Order } from '../../store/commerce';

const milestones = ['Confirmed', 'Preparing', 'On the way', 'Delivered'];

export default function OrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const { colors, formatPrice } = usePreferences();
  const { addProduct } = useStore();
  const { showToast } = useToast();
  const [loadedOrder, setOrder] = useState<Order | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [returnWindowDays, setReturnWindowDays] = useState(30);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [requestReason, setRequestReason] = useState('');
  const [requestError, setRequestError] = useState('');
  const [requestMessage, setRequestMessage] = useState('');
  const [requestBusy, setRequestBusy] = useState(false);
  const [now, setNow] = useState(0);

  const loadOrder = useCallback(async () => {
    if (!user || !id) {
      setRefreshing(false);
      return;
    }
    const requestKey = `${user.id}:${id}`;
    try {
      const [found, loyalty] = await Promise.all([
        getOrder(id),
        getLoyaltySummary().catch(() => null),
      ]);
      setOrder(found);
      if (loyalty?.returnWindowDays) setReturnWindowDays(loyalty.returnWindowDays);
      setError('');
      setLoadedKey(requestKey);
      setNow(Date.now());
    } catch (loadError) {
      setError(errorMessage(loadError, 'Could not load this order.'));
      setLoadedKey(requestKey);
    } finally {
      setRefreshing(false);
    }
  }, [id, user]);

  useEffect(() => {
    if (!user || !id) return;
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) return loadOrder();
      return undefined;
    });
    return () => {
      cancelled = true;
    };
  }, [id, loadOrder, user]);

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
          action={<Link href="/account" style={[styles.backText, { color: colors.green }]}>Sign in →</Link>}
        />
      </Screen>
    );
  }

  if (loading) {
    return <Screen><Text style={[styles.date, { color: colors.muted }]}>Loading order…</Text></Screen>;
  }

  if (!visibleOrder) {
    return (
      <Screen>
        {error ? <Text accessibilityRole="alert" style={[styles.error, { color: colors.danger }]}>{error}</Text> : null}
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
  const returnWindowOpen = Boolean(
    now &&
    deliveredAt &&
    now - deliveredAt <= returnWindowDays * 24 * 60 * 60 * 1000 &&
    now >= deliveredAt,
  );

  const handleBuyAgain = () => {
    triggerHaptic('success');
    for (const item of order.items) {
      addProduct(item.productId, item.color ?? undefined, item.quantity);
    }
    showToast({
      message: 'Added items back to your cart.',
      actionLabel: 'View cart',
      onAction: () => router.push('/cart'),
    });
  };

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
    <Screen
      keyboardAware
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshing(true);
        void loadOrder();
      }}
    >
      <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}>
        <Text style={[styles.backText, { color: colors.green }]}>←  Back</Text>
      </Pressable>
      <PageHeader subtitle="Order details" />
      <View style={[styles.hero, { backgroundColor: colors.paleGreen }]}>
        <View style={[styles.checkBadge, { backgroundColor: colors.green }]}>
          <Text style={[styles.check, { color: colors.isDark ? '#141714' : '#FFFFFF' }]}>
            {order.status === 'Cancelled' ? '×' : '✓'}
          </Text>
        </View>
        <Text style={[styles.thanks, { color: colors.ink }]}>
          Thanks, {order.address.fullName.split(' ')[0] || 'friend'}.
        </Text>
        <Text style={[styles.confirmed, { color: colors.muted }]}>
          {order.status === 'Cancelled' ? 'This order was cancelled.' : 'Your order is confirmed.'}
        </Text>
        <Text selectable style={[styles.orderId, { color: colors.green }]}>{order.id}</Text>
        <Text style={[styles.date, { color: colors.muted }]}>Placed {formatDate(order.createdAt)}</Text>
      </View>

      <View style={[styles.card, { backgroundColor: colors.white, borderColor: colors.line }]}>
        <Text style={[styles.cardTitle, { color: colors.ink }]}>Order progress</Text>
        {order.status !== 'Cancelled' ? milestones.map((step, index) => {
          const event = order.statusEvents?.find((e) => e.status === step);
          return (
            <View key={step} style={styles.milestone}>
              <View
                style={[
                  styles.milestoneDot,
                  { borderColor: colors.line },
                  index <= activeMilestone && { backgroundColor: colors.green, borderColor: colors.green },
                ]}
              />
              <Text
                style={[
                  styles.milestoneText,
                  { color: colors.muted, flex: 1 },
                  index <= activeMilestone && { color: colors.ink, fontWeight: '700' },
                ]}
              >
                {step}
              </Text>
              {event ? (
                <Text style={[styles.date, { color: colors.muted }]}>{formatDate(event.createdAt)}</Text>
              ) : null}
            </View>
          );
        }) : null}
        {order.carrierName || order.trackingNumber ? (
          <View style={styles.buyAgainWrap}>
            <Text style={[styles.addressText, { color: colors.ink }]}>
              Carrier: {order.carrierName || 'Not specified'}{order.trackingNumber ? ` · #${order.trackingNumber}` : ''}
            </Text>
            {order.trackingUrl && /^https:\/\//i.test(order.trackingUrl) ? (
              <Pressable
                accessibilityRole="link"
                onPress={() => void Linking.openURL(order.trackingUrl ?? '')}
                style={{ marginTop: 6 }}
              >
                <Text style={[styles.backText, { color: colors.green }]}>Track package ↗</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
        {order.deliveredAt ? (
          <Text style={[styles.demoNote, { color: colors.muted }]}>
            Delivered on {formatDate(order.deliveredAt)}.
          </Text>
        ) : null}
        <Text style={[styles.demoNote, { color: colors.muted }]}>
          Order details are stored in Supabase. Live carrier tracking is not connected.
        </Text>
      </View>

      <View style={[styles.card, { backgroundColor: colors.white, borderColor: colors.line }]}>
        <Text style={[styles.cardTitle, { color: colors.ink }]}>Your items</Text>
        {order.items.map((item) => (
          <View key={`${item.productId}:${item.color ?? ''}`} style={styles.lineItem}>
            <Text style={[styles.itemName, { color: colors.muted }]}>
              {item.quantity} × {item.name}{item.color ? ` · ${item.color}` : ''}
            </Text>
            <Text style={[styles.itemPrice, { color: colors.ink }]}>
              {formatPrice(item.quantity * item.price)}
            </Text>
          </View>
        ))}
        <View style={[styles.lineItem, styles.totalLine, { borderTopColor: colors.line }]}>
          <Text style={[styles.totalLabel, { color: colors.ink }]}>Subtotal</Text>
          <Text style={[styles.itemPrice, { color: colors.ink }]}>{formatPrice(order.subtotal)}</Text>
        </View>
        {order.discountAmount > 0 ? (
          <View style={styles.lineItem}>
            <Text style={[styles.totalLabel, { color: colors.ink }]}>
              Loyalty points ({order.pointsRedeemed.toLocaleString()})
            </Text>
            <Text style={[styles.itemPrice, { color: colors.ink }]}>− {formatPrice(order.discountAmount)}</Text>
          </View>
        ) : null}
        {(order.promoDiscountAmount ?? 0) > 0 ? (
          <View style={styles.lineItem}>
            <Text style={[styles.totalLabel, { color: colors.ink }]}>
              Promo{order.promoCode ? ` (${order.promoCode})` : ''}
            </Text>
            <Text style={[styles.itemPrice, { color: colors.green }]}>− {formatPrice(order.promoDiscountAmount ?? 0)}</Text>
          </View>
        ) : null}
        {(order.shippingAmount ?? 0) > 0 ? (
          <View style={styles.lineItem}>
            <Text style={[styles.totalLabel, { color: colors.ink }]}>Shipping</Text>
            <Text style={[styles.itemPrice, { color: colors.ink }]}>{formatPrice(order.shippingAmount ?? 0)}</Text>
          </View>
        ) : null}
        {(order.taxAmount ?? 0) > 0 ? (
          <View style={styles.lineItem}>
            <Text style={[styles.totalLabel, { color: colors.ink }]}>Tax</Text>
            <Text style={[styles.itemPrice, { color: colors.ink }]}>{formatPrice(order.taxAmount ?? 0)}</Text>
          </View>
        ) : null}
        <View style={styles.lineItem}>
          <Text style={[styles.totalLabel, { color: colors.ink }]}>Order total</Text>
          <Text style={[styles.orderTotalValue, { color: colors.green }]}>
            {formatPrice(
              Math.max(
                0,
                order.subtotal - order.discountAmount - (order.promoDiscountAmount ?? 0),
              ) + (order.shippingAmount ?? 0) + (order.taxAmount ?? 0),
            )}
          </Text>
        </View>
        <View style={styles.buyAgainWrap}>
          <ActionButton title="Buy again" onPress={handleBuyAgain} secondary />
        </View>
      </View>

      <View style={[styles.card, { backgroundColor: colors.white, borderColor: colors.line }]}>
        <Text style={[styles.cardTitle, { color: colors.ink }]}>Delivering to</Text>
        <Text style={[styles.addressName, { color: colors.ink }]}>{order.address.fullName}</Text>
        <Text style={[styles.addressText, { color: colors.muted }]}>{order.address.street}</Text>
        <Text style={[styles.addressText, { color: colors.muted }]}>
          {order.address.city}, {order.address.region} {order.address.postalCode}
        </Text>
        <Text style={[styles.addressText, { color: colors.muted }]}>
          {order.address.email} · {order.address.phone}
        </Text>
      </View>

      <View style={[styles.card, { backgroundColor: colors.white, borderColor: colors.line }]}>
        <Text style={[styles.cardTitle, { color: colors.ink }]}>Need to change this order?</Text>
        {order.requests?.map((request) => (
          <View key={request.id} style={[styles.requestRow, { borderBottomColor: colors.line }]}>
            <Text style={[styles.requestTitle, { color: colors.ink }]}>
              {request.type === 'cancellation' ? 'Cancellation' : 'Return'} request · {request.status}
            </Text>
            <Text style={[styles.requestReason, { color: colors.muted }]}>{request.reason}</Text>
            {request.adminNote ? (
              <Text style={[styles.requestReason, { color: colors.muted }]}>Store note: {request.adminNote}</Text>
            ) : null}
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
          <Text style={[styles.requestReason, { color: colors.muted }]}>
            Return requests are available for {returnWindowDays} days from the recorded delivery date.
          </Text>
        ) : null}
        {requestError ? <Text accessibilityRole="alert" style={[styles.error, { color: colors.danger }]}>{requestError}</Text> : null}
        {requestMessage ? <Text style={[styles.requestSuccess, { color: colors.green }]}>{requestMessage}</Text> : null}
        <Text style={[styles.demoNote, { color: colors.muted }]}>
          Requests need store approval. No payment refunds or carrier pickups are processed in this app.
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  back: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', marginBottom: 4 },
  backText: { fontSize: 14, fontWeight: '700' },
  hero: { alignItems: 'center', borderRadius: 18, padding: 22, marginBottom: 14 },
  checkBadge: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  check: { fontSize: 24, fontWeight: '700' },
  thanks: { fontFamily: serifFont, fontSize: 24, marginTop: 12 },
  confirmed: { fontSize: 14, marginTop: 5 },
  orderId: { fontSize: 12, fontWeight: '700', marginTop: 12, textAlign: 'center' },
  date: { fontSize: 12, marginTop: 4 },
  card: { borderWidth: 1, borderRadius: 16, padding: 16, marginBottom: 12 },
  cardTitle: { fontFamily: serifFont, fontSize: 19, marginBottom: 12 },
  milestone: { flexDirection: 'row', alignItems: 'center', paddingVertical: 7 },
  milestoneDot: { width: 12, height: 12, borderWidth: 1.5, borderRadius: 6, marginRight: 10 },
  milestoneText: { fontSize: 13 },
  demoNote: { fontSize: 12, lineHeight: 18, marginTop: 10 },
  lineItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', paddingVertical: 8 },
  itemName: { flex: 1, fontSize: 13, lineHeight: 19, marginRight: 10 },
  itemPrice: { fontSize: 14, fontWeight: '700' },
  orderTotalValue: { fontSize: 17, fontWeight: '700' },
  totalLine: { borderTopWidth: 1, marginTop: 5, paddingTop: 12 },
  totalLabel: { flex: 1, fontSize: 14, fontWeight: '700', marginRight: 10 },
  buyAgainWrap: { marginTop: 12 },
  addressName: { fontSize: 14, fontWeight: '700', marginBottom: 4 },
  addressText: { fontSize: 13, lineHeight: 19 },
  error: { fontSize: 13, marginTop: 8, marginBottom: 8 },
  requestRow: { borderBottomWidth: 1, paddingVertical: 10, marginBottom: 10 },
  requestTitle: { fontSize: 13, fontWeight: '700', textTransform: 'capitalize' },
  requestReason: { fontSize: 13, lineHeight: 19, marginTop: 4 },
  requestSuccess: { fontSize: 13, marginTop: 8 },
});
