import { Link, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  ActionButton,
  Heading,
  PageHeader,
  Screen,
  TextField,
  theme,
} from '../components/store-ui';
import { formatMoney } from '../data/products';
import { emptyAddress, parseCartLineKey, type Address, type SavedAddress } from '../store/commerce';
import { useStore } from '../store/store-context';
import { useAuth } from '../auth/auth-context';
import { errorMessage } from '../lib/error-message';
import { createOrder } from '../services/orders-api';
import { getProfile } from '../services/profile-api';
import { getLoyaltySummary, type LoyaltySummary } from '../services/loyalty-api';
import { loyaltyDiscount, maximumRedeemablePoints } from '../store/loyalty';
import {
  getDeliveryRange,
  listSavedAddresses,
  saveAddress,
  type DeliveryRange,
} from '../services/addresses-api';

type AddressField = keyof Address;

const fields: { key: AddressField; label: string; keyboardType?: 'email-address' | 'phone-pad' }[] = [
  { key: 'fullName', label: 'Full name' },
  { key: 'email', label: 'Email address', keyboardType: 'email-address' },
  { key: 'phone', label: 'Phone number', keyboardType: 'phone-pad' },
  { key: 'street', label: 'Street address' },
  { key: 'city', label: 'City' },
  { key: 'region', label: 'State / region' },
  { key: 'postalCode', label: 'Postal code' },
];

export default function CheckoutScreen() {
  const { cart, cartCount, cartTotal, clearCart, products } = useStore();
  const { user } = useAuth();
  const [address, setAddress] = useState<Address>({ ...emptyAddress });
  const [errors, setErrors] = useState<Partial<Record<AddressField | 'form', string>>>({});
  const [busy, setBusy] = useState(false);
  const [deliveryLoadedFor, setDeliveryLoadedFor] = useState<string | null>(null);
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);
  const [addressLabel, setAddressLabel] = useState('Home');
  const [saveForNextTime, setSaveForNextTime] = useState(true);
  const [makeDefault, setMakeDefault] = useState(true);
  const [deliveryRange, setDeliveryRange] = useState<DeliveryRange>(null);
  const [loyaltySummary, setLoyaltySummary] = useState<LoyaltySummary | null>(null);
  const [loyaltyLoadedFor, setLoyaltyLoadedFor] = useState<string | null>(null);
  const [loyaltyError, setLoyaltyError] = useState('');
  const [pointsToRedeem, setPointsToRedeem] = useState('0');
  const [step, setStep] = useState<1 | 2>(1);
  const deliveryLoading = Boolean(user && deliveryLoadedFor !== user.id);

  useEffect(() => {
    if (!user) return;
    let active = true;
    Promise.all([listSavedAddresses(), getProfile(), getDeliveryRange()])
      .then(([addresses, profile, range]) => {
        if (!active) return;
        setSavedAddresses(addresses);
        setDeliveryRange(range);
        const selected = addresses.find((item) => item.isDefault) ?? addresses[0];
        if (selected) {
          setSelectedAddressId(selected.id);
          setAddress(selected);
          setAddressLabel(selected.label);
          setMakeDefault(selected.isDefault);
        } else {
          setAddress({ ...profile });
        }
      })
      .catch((error: unknown) => {
        if (active) setErrors({ form: errorMessage(error, 'Could not load saved delivery details.') });
      })
      .finally(() => {
        if (active) setDeliveryLoadedFor(user.id);
      });
    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    getLoyaltySummary()
      .then((summary) => {
        if (!active) return;
        setLoyaltySummary(summary);
        setLoyaltyLoadedFor(user.id);
        setLoyaltyError('');
      })
      .catch((error: unknown) => {
        if (!active) return;
        setLoyaltyError(errorMessage(error, 'Could not load your rewards balance.'));
        setLoyaltyLoadedFor(user.id);
      });
    return () => {
      active = false;
    };
  }, [user]);

  const visibleLoyalty = loyaltyLoadedFor === user?.id ? loyaltySummary : null;
  const maximumPoints = visibleLoyalty
    ? maximumRedeemablePoints(
      visibleLoyalty.balance,
      cartTotal,
      visibleLoyalty.pointsPerDollarOff,
      visibleLoyalty.maxRedemptionPercent,
    )
    : 0;
  const parsedPoints = pointsToRedeem.trim() === '' ? 0 : Number(pointsToRedeem);
  const pointsError = visibleLoyalty && (
    !Number.isSafeInteger(parsedPoints) ||
    parsedPoints < 0 ||
    parsedPoints > maximumPoints
  )
    ? `You can redeem up to ${maximumPoints.toLocaleString()} points on this order.`
    : '';
  const discount = visibleLoyalty && !pointsError
    ? loyaltyDiscount(parsedPoints, visibleLoyalty.pointsPerDollarOff)
    : 0;
  const reviewItems = Object.entries(cart).map(([key, quantity]) => {
    const line = parseCartLineKey(key);
    const product = products.find((item) => item.id === line.productId);
    return {
      key,
      name: product?.name ?? 'Unavailable product',
      color: line.color,
      quantity,
      price: product?.price ?? 0,
    };
  });

  const updateField = (key: AddressField, value: string) => {
    setAddress((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined, form: undefined }));
  };

  const validateDelivery = () => {
    if (!user) {
      setErrors({ form: 'Sign in before placing an order.' });
      return false;
    }
    const nextErrors: Partial<Record<AddressField | 'form', string>> = {};
    for (const field of fields) {
      if (!address[field.key].trim()) nextErrors[field.key] = 'Please fill out this field.';
    }
    if (address.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address.email)) {
      nextErrors.email = 'Enter a valid email address.';
    }
    if (cartCount === 0) nextErrors.form = 'Your cart is empty. Add an item before continuing.';
    if (pointsError) nextErrors.form = pointsError;

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const continueToReview = () => {
    if (validateDelivery()) setStep(2);
  };

  const submitOrder = async () => {
    if (!user) {
      setErrors({ form: 'Sign in before placing an order.' });
      setStep(1);
      return;
    }
    if (!validateDelivery()) {
      setStep(1);
      return;
    }
    setBusy(true);
    try {
      const orderAddress = { ...address, email: user.email ?? address.email };
      if (saveForNextTime) {
        await saveAddress(
          selectedAddressId,
          addressLabel,
          orderAddress,
          makeDefault || savedAddresses.length === 0,
        );
      }
      const orderId = await createOrder(cart, orderAddress, parsedPoints);
      clearCart();
      router.replace({ pathname: '/orders/[id]', params: { id: orderId } });
    } catch (error) {
      setErrors({
        form: errorMessage(error, 'Could not place your order. Please try again.'),
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen keyboardAware contentStyle={styles.screen}>
      <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}>
        <Text style={styles.backText}>←  Back</Text>
      </Pressable>
      <PageHeader subtitle={step === 1 ? 'Step 1 of 2 · Delivery' : 'Step 2 of 2 · Review'} />
      <View
        accessibilityLabel={`Checkout step ${step} of 2: ${step === 1 ? 'Delivery details' : 'Review order'}`}
        accessible
        style={styles.progress}
      >
        <View style={styles.progressTrack}>
          <View style={[styles.progressSegment, styles.progressComplete]} />
          <View style={[styles.progressSegment, step === 2 && styles.progressComplete]} />
        </View>
        <View style={styles.progressLabels}>
          <Text style={[styles.progressLabel, step === 1 && styles.progressLabelActive]}>Delivery</Text>
          <Text style={[styles.progressLabel, step === 2 && styles.progressLabelActive]}>Review</Text>
        </View>
      </View>
      <Heading
        kicker={step === 1 ? 'STEP 1 · DELIVERY' : 'STEP 2 · REVIEW'}
        title={step === 1 ? 'Where should we send it?' : 'Review your good things.'}
        description={step === 1
          ? 'Confirm your delivery details. You can review everything before placing the order.'
          : 'Check your delivery details and order total before placing your request. Payment is not collected.'}
      />
      {!user ? (
        <View style={styles.form}>
          <Text style={styles.formError}>Sign in before placing an order.</Text>
          <Link href="/account" asChild>
            <Pressable accessibilityRole="button" style={styles.signInButton}>
              <Text style={styles.signInText}>Sign in or create account</Text>
            </Pressable>
          </Link>
        </View>
      ) : null}
      {errors.form ? <Text accessibilityRole="alert" style={styles.formError}>{errors.form}</Text> : null}
      {user && step === 1 ? <View style={styles.form}>
        <Text style={styles.sectionTitle}>Saved addresses</Text>
        {savedAddresses.map((saved) => (
          <Pressable
            key={saved.id}
            accessibilityRole="button"
            accessibilityLabel={`${saved.label}${saved.isDefault ? ', default address' : ''}`}
            accessibilityState={{ selected: selectedAddressId === saved.id }}
            onPress={() => {
              setSelectedAddressId(saved.id);
              setAddress(saved);
              setAddressLabel(saved.label);
              setMakeDefault(saved.isDefault);
            }}
            style={[styles.savedAddress, selectedAddressId === saved.id && styles.selectedAddress]}
          >
            <Text style={styles.savedAddressTitle}>
              {saved.label}{saved.isDefault ? ' · Default' : ''}
            </Text>
            <Text style={styles.savedAddressText}>
              {saved.street}, {saved.city}, {saved.region} {saved.postalCode}
            </Text>
          </Pressable>
        ))}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add a new delivery address"
          onPress={() => {
            setSelectedAddressId(null);
            setAddress({ ...emptyAddress, email: user.email ?? '' });
            setAddressLabel('Home');
            setMakeDefault(savedAddresses.length === 0);
          }}
          style={styles.newAddressButton}
        >
          <Text style={styles.newAddressText}>＋ Add a new address</Text>
        </Pressable>
        <TextField
          label="Address label"
          value={addressLabel}
          onChangeText={setAddressLabel}
          maxLength={40}
          placeholder="Home, work…"
        />
        {fields.map((field) => (
          <TextField
            key={field.key}
            label={field.label}
            value={field.key === 'email' ? user.email ?? '' : address[field.key]}
            onChangeText={(value) => updateField(field.key, value)}
            error={errors[field.key]}
            keyboardType={field.keyboardType}
            editable={field.key !== 'email'}
            autoCapitalize={field.key === 'email' ? 'none' : 'words'}
            autoComplete={
              field.key === 'fullName' ? 'name'
                : field.key === 'email' ? 'email'
                  : field.key === 'phone' ? 'tel'
                    : field.key === 'street' ? 'street-address'
                      : 'off'
            }
          />
        ))}
        <Pressable
          accessibilityRole="checkbox"
          accessibilityLabel="Save this address to my account"
          accessibilityState={{ checked: saveForNextTime }}
          onPress={() => setSaveForNextTime((value) => !value)}
          style={styles.checkRow}
        >
          <View style={[styles.checkBox, saveForNextTime && styles.checkBoxChecked]}>
            {saveForNextTime ? <Text style={styles.checkMark}>✓</Text> : null}
          </View>
          <Text style={styles.checkLabel}>Save this address to my account</Text>
        </Pressable>
        {savedAddresses.length > 0 ? (
          <Pressable
            accessibilityRole="checkbox"
            accessibilityLabel="Make this my default address"
            accessibilityState={{ checked: makeDefault }}
            onPress={() => setMakeDefault((value) => !value)}
            style={styles.checkRow}
          >
            <View style={[styles.checkBox, makeDefault && styles.checkBoxChecked]}>
              {makeDefault ? <Text style={styles.checkMark}>✓</Text> : null}
            </View>
            <Text style={styles.checkLabel}>Make this my default address</Text>
          </Pressable>
        ) : null}
      </View> : null}
      {user && step === 1 ? (
        <View style={styles.loyalty}>
          <Text style={styles.estimateTitle}>Goodkind rewards</Text>
          {loyaltyError ? <Text accessibilityRole="alert" style={styles.formError}>{loyaltyError}</Text> : null}
          {visibleLoyalty ? (
            <>
              <Text style={styles.estimateText}>
                Balance: {visibleLoyalty.balance.toLocaleString()} points. Redeem up to {visibleLoyalty.maxRedemptionPercent}% of your subtotal.
              </Text>
              <View style={styles.loyaltySpacer} />
              <TextField
                label="Points to redeem"
                value={pointsToRedeem}
                onChangeText={(value) => setPointsToRedeem(value.replace(/\D/g, ''))}
                keyboardType="number-pad"
                accessibilityLabel="Loyalty points to redeem"
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Use the maximum number of reward points"
                onPress={() => setPointsToRedeem(String(maximumPoints))}
                style={styles.maxPointsButton}
              >
                <Text style={styles.maxPointsText}>Use maximum ({maximumPoints.toLocaleString()} points)</Text>
              </Pressable>
              {pointsError ? <Text accessibilityRole="alert" style={styles.formError}>{pointsError}</Text> : null}
              <Text style={styles.estimateText}>
                Estimated reward discount: {formatMoney(discount)}
              </Text>
            </>
          ) : (
            <Text style={styles.estimateText}>
              {loyaltyLoadedFor === user.id ? 'Rewards are unavailable; you can still place your order without redeeming points.' : 'Loading your points balance…'}
            </Text>
          )}
        </View>
      ) : null}
      {user && step === 2 ? (
        <>
          <View style={styles.reviewCard}>
            <View style={styles.reviewHeader}>
              <Text style={styles.sectionTitle}>Delivery address</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Edit delivery details"
                onPress={() => setStep(1)}
                style={styles.editButton}
              >
                <Text style={styles.editText}>Edit</Text>
              </Pressable>
            </View>
            <Text style={styles.reviewStrong}>{address.fullName}</Text>
            <Text style={styles.reviewText}>{address.street}</Text>
            <Text style={styles.reviewText}>
              {address.city}, {address.region} {address.postalCode}
            </Text>
            <Text style={styles.reviewText}>{user.email ?? address.email} · {address.phone}</Text>
          </View>
          <View style={styles.reviewCard}>
            <Text style={styles.sectionTitle}>Your items · {cartCount}</Text>
            {reviewItems.map((item) => (
              <View key={item.key} style={styles.reviewItem}>
                <Text style={styles.reviewText}>
                  {item.quantity} × {item.name}{item.color ? ` · ${item.color}` : ''}
                </Text>
                <Text style={styles.reviewStrong}>
                  {formatMoney(item.price * item.quantity)}
                </Text>
              </View>
            ))}
            <View style={[styles.reviewItem, styles.reviewSubtotal]}>
              <Text style={styles.reviewText}>Subtotal</Text>
              <Text style={styles.reviewStrong}>{formatMoney(cartTotal)}</Text>
            </View>
            {discount > 0 ? (
              <View style={styles.reviewItem}>
                <Text style={styles.reviewText}>
                  Rewards · {parsedPoints.toLocaleString()} points
                </Text>
                <Text style={styles.reviewStrong}>− {formatMoney(discount)}</Text>
              </View>
            ) : null}
            <View style={styles.reviewItem}>
              <Text style={styles.reviewTotalLabel}>Order total</Text>
              <Text accessibilityLiveRegion="polite" style={styles.reviewTotal}>
                {formatMoney(cartTotal - discount)}
              </Text>
            </View>
          </View>
          <View style={styles.estimate}>
            <Text style={styles.estimateTitle}>Delivery estimate</Text>
            <Text style={styles.estimateText}>
              {deliveryRange
                ? `${deliveryRange.minimum}–${deliveryRange.maximum} business days (store estimate)`
                : 'The store has not configured a delivery estimate yet.'}
            </Text>
          </View>
          <ActionButton
            title="Back to delivery details"
            onPress={() => setStep(1)}
            secondary
          />
          <View style={styles.placeOrder}>
            <ActionButton
              title={busy ? 'Placing order…' : 'Place order'}
              accessibilityHint="Submits this order request to the store. No payment will be collected."
              onPress={submitOrder}
              disabled={!cartCount || busy || Boolean(pointsError)}
            />
          </View>
        </>
      ) : null}
      {user && step === 1 ? (
        <ActionButton
          title={deliveryLoading ? 'Loading delivery details…' : 'Review order'}
          accessibilityHint="Checks your delivery details and shows the final order summary."
          onPress={continueToReview}
          disabled={busy || deliveryLoading}
        />
      ) : null}
      <Text style={styles.disclaimer}>
        Supabase verifies prices and stores your order. This app does not process payment or provide live shipping.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { paddingBottom: 36 },
  back: { alignSelf: 'flex-start', minHeight: 40, justifyContent: 'center', marginBottom: 4 },
  backText: { color: theme.green, fontSize: 14, fontWeight: '700' },
  progress: { marginBottom: 17 },
  progressTrack: { flexDirection: 'row', gap: 6 },
  progressSegment: { flex: 1, height: 5, borderRadius: 3, backgroundColor: theme.line },
  progressComplete: { backgroundColor: theme.green },
  progressLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  progressLabel: { color: theme.muted, fontSize: 12 },
  progressLabelActive: { color: theme.green, fontWeight: '700' },
  form: { marginTop: 4 },
  sectionTitle: { color: theme.ink, fontSize: 15, fontWeight: '700', marginBottom: 10 },
  savedAddress: {
    backgroundColor: theme.white,
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 12,
    padding: 13,
    marginBottom: 8,
  },
  selectedAddress: { borderColor: theme.green, backgroundColor: theme.paleGreen },
  savedAddressTitle: { color: theme.ink, fontSize: 14, fontWeight: '700' },
  savedAddressText: { color: theme.muted, fontSize: 13, lineHeight: 19, marginTop: 3 },
  newAddressButton: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', marginBottom: 8 },
  newAddressText: { color: theme.green, fontSize: 14, fontWeight: '700' },
  checkRow: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 },
  checkBox: {
    width: 22,
    height: 22,
    borderWidth: 1.5,
    borderColor: theme.green,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.white,
  },
  checkBoxChecked: { backgroundColor: theme.green },
  checkMark: { color: theme.white, fontSize: 13, fontWeight: '700' },
  checkLabel: { flex: 1, color: theme.ink, fontSize: 13, lineHeight: 18 },
  formError: { color: theme.danger, backgroundColor: '#FFF0E8', borderRadius: 10, padding: 12, fontSize: 13, lineHeight: 19, marginBottom: 12 },
  signInButton: { minHeight: 48, justifyContent: 'center', alignItems: 'center', backgroundColor: theme.green, borderRadius: 12 },
  signInText: { color: theme.white, fontSize: 14, fontWeight: '700' },
  reviewCard: {
    backgroundColor: theme.white,
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
  },
  reviewHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  editButton: { minWidth: 44, minHeight: 40, justifyContent: 'center', alignItems: 'flex-end' },
  editText: { color: theme.green, fontSize: 14, fontWeight: '700' },
  reviewItem: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, paddingVertical: 8 },
  reviewSubtotal: { borderTopWidth: 1, borderTopColor: theme.line, marginTop: 4, paddingTop: 12 },
  reviewText: { flex: 1, color: theme.muted, fontSize: 13, lineHeight: 19 },
  reviewStrong: { color: theme.ink, fontSize: 14, fontWeight: '700' },
  reviewTotalLabel: { color: theme.ink, fontSize: 15, fontWeight: '700' },
  reviewTotal: { color: theme.green, fontSize: 18, fontWeight: '700' },
  estimate: { backgroundColor: theme.paleGreen, borderRadius: 12, padding: 14, marginBottom: 14 },
  loyalty: {
    backgroundColor: theme.white,
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 14,
    padding: 14,
    marginTop: 8,
    marginBottom: 14,
  },
  loyaltySpacer: { height: 10 },
  maxPointsButton: { alignSelf: 'flex-start', minHeight: 40, justifyContent: 'center', marginBottom: 4 },
  maxPointsText: { color: theme.green, fontSize: 13, fontWeight: '700' },
  estimateTitle: { color: theme.ink, fontSize: 14, fontWeight: '700' },
  estimateText: { color: theme.muted, fontSize: 13, lineHeight: 19, marginTop: 4 },
  placeOrder: { marginTop: 10 },
  disclaimer: { color: theme.muted, fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 14 },
});
