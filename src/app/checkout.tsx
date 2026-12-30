import { Link, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  ActionButton,
  Heading,
  PageHeader,
  Screen,
  TextField,
} from '../components/store-ui';
import { useToast } from '../components/toast';
import { formatMoney } from '../data/products';
import { emptyAddress, parseCartLineKey, type Address, type SavedAddress } from '../store/commerce';
import { estimateOrderTotals } from '../store/currency';
import { usePreferences } from '../store/preferences-context';
import { useStore } from '../store/store-context';
import { useAuth } from '../auth/auth-context';
import { errorMessage } from '../lib/error-message';
import { createOrder } from '../services/orders-api';
import { validatePromoCode, type AppliedPromo } from '../services/promos-api';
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
  const { colors, currency, formatPrice } = usePreferences();
  const { showToast } = useToast();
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
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<AppliedPromo | null>(null);
  const [promoBusy, setPromoBusy] = useState(false);
  const [promoError, setPromoError] = useState('');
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
  const promoDiscount = appliedPromo ? Math.min(appliedPromo.discountAmount, Math.max(0, cartTotal - discount)) : 0;
  const estimate = estimateOrderTotals(cartTotal, discount + promoDiscount);

  const handleApplyPromo = async () => {
    setPromoBusy(true);
    setPromoError('');
    try {
      const promo = await validatePromoCode(promoInput, cartTotal);
      setAppliedPromo(promo);
      showToast(`Promo ${promo.code} applied!`);
    } catch (err) {
      setAppliedPromo(null);
      setPromoError(errorMessage(err, 'That promo code could not be applied.'));
    } finally {
      setPromoBusy(false);
    }
  };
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
      const value = field.key === 'email' ? (user.email ?? address.email) : address[field.key];
      if (!value.trim()) nextErrors[field.key] = 'Please fill out this field.';
    }
    const emailValue = (user.email ?? address.email).trim();
    if (emailValue && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailValue)) {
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
      // Create the order first so a failed order never mutates saved addresses.
      const orderId = await createOrder(cart, orderAddress, parsedPoints, appliedPromo?.code ?? null);
      if (saveForNextTime) {
        saveAddress(
          selectedAddressId,
          addressLabel,
          orderAddress,
          makeDefault || savedAddresses.length === 0,
        ).catch(() => {
          showToast('Order placed, though we could not save this address.');
        });
      }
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

  const activeText = { color: colors.isDark ? '#141714' : '#FFFFFF' };

  return (
    <Screen keyboardAware contentStyle={styles.screen}>
      <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}>
        <Text style={[styles.backText, { color: colors.green }]}>←  Back</Text>
      </Pressable>
      <PageHeader subtitle={step === 1 ? 'Step 1 of 2 · Delivery' : 'Step 2 of 2 · Review'} />
      <View
        accessibilityLabel={`Checkout step ${step} of 2: ${step === 1 ? 'Delivery details' : 'Review order'}`}
        accessible
        style={styles.progress}
      >
        <View style={styles.progressTrack}>
          <View style={[styles.progressSegment, { backgroundColor: colors.green }]} />
          <View style={[styles.progressSegment, { backgroundColor: step === 2 ? colors.green : colors.line }]} />
        </View>
        <View style={styles.progressLabels}>
          <Text style={[styles.progressLabel, { color: step === 1 ? colors.green : colors.muted }, step === 1 && styles.bold]}>Delivery</Text>
          <Text style={[styles.progressLabel, { color: step === 2 ? colors.green : colors.muted }, step === 2 && styles.bold]}>Review</Text>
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
          <Text style={[styles.formError, { color: colors.danger, backgroundColor: colors.dangerBg }]}>
            Sign in before placing an order.
          </Text>
          <Link href="/account" asChild>
            <Pressable
              accessibilityRole="button"
              style={StyleSheet.flatten([styles.signInButton, { backgroundColor: colors.green }])}
            >
              <Text style={[styles.signInText, activeText]}>Sign in or create account</Text>
            </Pressable>
          </Link>
        </View>
      ) : null}
      {errors.form ? (
        <Text accessibilityRole="alert" style={[styles.formError, { color: colors.danger, backgroundColor: colors.dangerBg }]}>
          {errors.form}
        </Text>
      ) : null}
      {user && step === 1 ? (
        <View style={styles.form}>
          <Text style={[styles.sectionTitle, { color: colors.ink }]}>Saved addresses</Text>
          {savedAddresses.map((saved) => {
            const selected = selectedAddressId === saved.id;
            return (
              <Pressable
                key={saved.id}
                accessibilityRole="button"
                accessibilityLabel={`${saved.label}${saved.isDefault ? ', default address' : ''}`}
                accessibilityState={{ selected }}
                onPress={() => {
                  setSelectedAddressId(saved.id);
                  setAddress(saved);
                  setAddressLabel(saved.label);
                  setMakeDefault(saved.isDefault);
                }}
                style={[
                  styles.savedAddress,
                  { backgroundColor: colors.white, borderColor: colors.line },
                  selected && { borderColor: colors.green, backgroundColor: colors.paleGreen },
                ]}
              >
                <Text style={[styles.savedAddressTitle, { color: colors.ink }]}>
                  {saved.label}{saved.isDefault ? ' · Default' : ''}
                </Text>
                <Text style={[styles.savedAddressText, { color: colors.muted }]}>
                  {saved.street}, {saved.city}, {saved.region} {saved.postalCode}
                </Text>
              </Pressable>
            );
          })}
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
            <Text style={[styles.newAddressText, { color: colors.green }]}>＋ Add a new address</Text>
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
            <View
              style={[
                styles.checkBox,
                { borderColor: colors.green, backgroundColor: colors.white },
                saveForNextTime && { backgroundColor: colors.green },
              ]}
            >
              {saveForNextTime ? <Text style={[styles.checkMark, activeText]}>✓</Text> : null}
            </View>
            <Text style={[styles.checkLabel, { color: colors.ink }]}>Save this address to my account</Text>
          </Pressable>
          {savedAddresses.length > 0 ? (
            <Pressable
              accessibilityRole="checkbox"
              accessibilityLabel="Make this my default address"
              accessibilityState={{ checked: makeDefault }}
              onPress={() => setMakeDefault((value) => !value)}
              style={styles.checkRow}
            >
              <View
                style={[
                  styles.checkBox,
                  { borderColor: colors.green, backgroundColor: colors.white },
                  makeDefault && { backgroundColor: colors.green },
                ]}
              >
                {makeDefault ? <Text style={[styles.checkMark, activeText]}>✓</Text> : null}
              </View>
              <Text style={[styles.checkLabel, { color: colors.ink }]}>Make this my default address</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {user && step === 1 ? (
        <>
          <View style={[styles.loyalty, { backgroundColor: colors.white, borderColor: colors.line }]}>
            <Text style={[styles.estimateTitle, { color: colors.ink }]}>Promo code</Text>
            <View style={styles.loyaltySpacer} />
            <TextField
              label="Have a code?"
              value={promoInput}
              onChangeText={(value) => {
                setPromoInput(value.toUpperCase());
                setPromoError('');
              }}
              autoCapitalize="characters"
              placeholder="e.g. WELCOME10"
            />
            {promoError ? (
              <Text accessibilityRole="alert" style={[styles.formError, { color: colors.danger, backgroundColor: colors.dangerBg }]}>
                {promoError}
              </Text>
            ) : null}
            {appliedPromo ? (
              <View style={styles.appliedPromoRow}>
                <Text style={[styles.estimateText, { color: colors.green, flex: 1 }]}>
                  ✓ {appliedPromo.code} applied (−{formatPrice(promoDiscount)} estimate)
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setAppliedPromo(null);
                    setPromoInput('');
                    setPromoError('');
                  }}
                >
                  <Text style={[styles.editText, { color: colors.danger }]}>Remove</Text>
                </Pressable>
              </View>
            ) : null}
            <View style={styles.loyaltySpacer} />
            <ActionButton
              title={promoBusy ? 'Checking…' : appliedPromo ? 'Update promo code' : 'Apply promo code'}
              onPress={() => void handleApplyPromo()}
              disabled={promoBusy || !promoInput.trim()}
              secondary
            />
          </View>
          <View style={[styles.loyalty, { backgroundColor: colors.white, borderColor: colors.line }]}>
            <Text style={[styles.estimateTitle, { color: colors.ink }]}>Goodkind rewards</Text>
          {loyaltyError ? (
            <Text accessibilityRole="alert" style={[styles.formError, { color: colors.danger, backgroundColor: colors.dangerBg }]}>
              {loyaltyError}
            </Text>
          ) : null}
          {visibleLoyalty ? (
            <>
              <Text style={[styles.estimateText, { color: colors.muted }]}>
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
              <View style={styles.presetRow}>
                {[
                  { label: 'None', value: 0 },
                  { label: '25%', value: Math.floor(maximumPoints * 0.25) },
                  { label: '50%', value: Math.floor(maximumPoints * 0.5) },
                  { label: 'Max', value: maximumPoints },
                ].map((preset) => {
                  const selected = parsedPoints === preset.value;
                  return (
                    <Pressable
                      key={preset.label}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      onPress={() => setPointsToRedeem(String(preset.value))}
                      style={[
                        styles.presetChip,
                        { backgroundColor: colors.paper, borderColor: colors.line },
                        selected && { backgroundColor: colors.green, borderColor: colors.green },
                      ]}
                    >
                      <Text style={[styles.presetChipText, { color: colors.ink }, selected && activeText]}>
                        {preset.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              {pointsError ? (
                <Text accessibilityRole="alert" style={[styles.formError, { color: colors.danger, backgroundColor: colors.dangerBg }]}>
                  {pointsError}
                </Text>
              ) : null}
              <Text style={[styles.estimateText, { color: colors.muted }]}>
                Estimated reward discount: {formatPrice(discount)}
              </Text>
            </>
          ) : (
            <Text style={[styles.estimateText, { color: colors.muted }]}>
              {loyaltyLoadedFor === user.id ? 'Rewards are unavailable; you can still place your order without redeeming points.' : 'Loading your points balance…'}
            </Text>
          )}
          </View>
        </>
      ) : null}
      {user && step === 2 ? (
        <>
          <View style={[styles.reviewCard, { backgroundColor: colors.white, borderColor: colors.line }]}>
            <View style={styles.reviewHeader}>
              <Text style={[styles.sectionTitle, { color: colors.ink }]}>Delivery address</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Edit delivery details"
                onPress={() => setStep(1)}
                style={styles.editButton}
              >
                <Text style={[styles.editText, { color: colors.green }]}>Edit</Text>
              </Pressable>
            </View>
            <Text style={[styles.reviewStrong, { color: colors.ink }]}>{address.fullName}</Text>
            <Text style={[styles.reviewText, { color: colors.muted }]}>{address.street}</Text>
            <Text style={[styles.reviewText, { color: colors.muted }]}>
              {address.city}, {address.region} {address.postalCode}
            </Text>
            <Text style={[styles.reviewText, { color: colors.muted }]}>{user.email ?? address.email} · {address.phone}</Text>
          </View>
          <View style={[styles.reviewCard, { backgroundColor: colors.white, borderColor: colors.line }]}>
            <Text style={[styles.sectionTitle, { color: colors.ink }]}>Your items · {cartCount}</Text>
            {reviewItems.map((item) => (
              <View key={item.key} style={styles.reviewItem}>
                <Text style={[styles.reviewText, { color: colors.muted }]}>
                  {item.quantity} × {item.name}{item.color ? ` · ${item.color}` : ''}
                </Text>
                <Text style={[styles.reviewStrong, { color: colors.ink }]}>
                  {formatPrice(item.price * item.quantity)}
                </Text>
              </View>
            ))}
            <View style={[styles.reviewItem, styles.reviewSubtotal, { borderTopColor: colors.line }]}>
              <Text style={[styles.reviewText, { color: colors.muted }]}>Subtotal</Text>
              <Text style={[styles.reviewStrong, { color: colors.ink }]}>{formatPrice(estimate.subtotal)}</Text>
            </View>
            {discount > 0 ? (
              <View style={styles.reviewItem}>
                <Text style={[styles.reviewText, { color: colors.muted }]}>
                  Rewards · {parsedPoints.toLocaleString()} points
                </Text>
                <Text style={[styles.reviewStrong, { color: colors.ink }]}>− {formatPrice(estimate.discount)}</Text>
              </View>
            ) : null}
            {promoDiscount > 0 && appliedPromo ? (
              <View style={styles.reviewItem}>
                <Text style={[styles.reviewText, { color: colors.muted }]}>
                  Promo · {appliedPromo.code}
                </Text>
                <Text style={[styles.reviewStrong, { color: colors.green }]}>− {formatPrice(promoDiscount)}</Text>
              </View>
            ) : null}
            <View style={styles.reviewItem}>
              <Text style={[styles.reviewText, { color: colors.muted }]}>Estimated shipping</Text>
              <Text style={[styles.reviewStrong, { color: estimate.shipping === 0 ? colors.green : colors.ink }]}>
                {estimate.shipping === 0 ? 'Free' : formatPrice(estimate.shipping)}
              </Text>
            </View>
            <View style={styles.reviewItem}>
              <Text style={[styles.reviewText, { color: colors.muted }]}>Estimated tax (8%)</Text>
              <Text style={[styles.reviewStrong, { color: colors.ink }]}>{formatPrice(estimate.tax)}</Text>
            </View>
            <View style={styles.reviewItem}>
              <Text style={[styles.reviewTotalLabel, { color: colors.ink }]}>Estimated total</Text>
              <Text accessibilityLiveRegion="polite" style={[styles.reviewTotal, { color: colors.green }]}>
                {formatPrice(estimate.estimatedTotal)}
              </Text>
            </View>
            {currency !== 'USD' ? (
              <Text style={[styles.estimateText, { color: colors.muted }]}>
                Converted to {currency} for display. Order settles in USD ({formatMoney(Math.max(0, cartTotal - discount - promoDiscount))} before shipping/tax).
              </Text>
            ) : null}
          </View>
          <View style={[styles.estimate, { backgroundColor: colors.paleGreen }]}>
            <Text style={[styles.estimateTitle, { color: colors.ink }]}>Delivery estimate</Text>
            <Text style={[styles.estimateText, { color: colors.muted }]}>
              {deliveryRange
                ? `${deliveryRange.minimum}–${deliveryRange.maximum} business days (store estimate)`
                : 'The store has not configured a delivery estimate yet.'}
            </Text>
          </View>
          <ActionButton title="Back to delivery details" onPress={() => setStep(1)} secondary />
          <View style={styles.placeOrder}>
            <ActionButton
              title={busy ? 'Placing order…' : 'Place order'}
              accessibilityHint="Submits this order request to the store. No payment will be collected."
              onPress={() => void submitOrder()}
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
      <Text style={[styles.disclaimer, { color: colors.muted }]}>
        Supabase verifies prices and stores your order. This app does not process payment or provide live shipping.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { paddingBottom: 36 },
  back: { alignSelf: 'flex-start', minHeight: 40, justifyContent: 'center', marginBottom: 4 },
  backText: { fontSize: 14, fontWeight: '700' },
  progress: { marginBottom: 17 },
  progressTrack: { flexDirection: 'row', gap: 6 },
  progressSegment: { flex: 1, height: 5, borderRadius: 3 },
  progressLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  progressLabel: { fontSize: 12 },
  bold: { fontWeight: '700' },
  form: { marginTop: 4 },
  sectionTitle: { fontSize: 15, fontWeight: '700', marginBottom: 10 },
  savedAddress: { borderWidth: 1, borderRadius: 12, padding: 13, marginBottom: 8 },
  savedAddressTitle: { fontSize: 14, fontWeight: '700' },
  savedAddressText: { fontSize: 13, lineHeight: 19, marginTop: 3 },
  newAddressButton: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', marginBottom: 8 },
  newAddressText: { fontSize: 14, fontWeight: '700' },
  checkRow: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 },
  checkBox: { width: 22, height: 22, borderWidth: 1.5, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  checkMark: { fontSize: 13, fontWeight: '700' },
  checkLabel: { flex: 1, fontSize: 13, lineHeight: 18 },
  formError: { borderRadius: 10, padding: 12, fontSize: 13, lineHeight: 19, marginBottom: 12 },
  signInButton: { minHeight: 48, justifyContent: 'center', alignItems: 'center', borderRadius: 12 },
  signInText: { fontSize: 14, fontWeight: '700' },
  reviewCard: { borderWidth: 1, borderRadius: 14, padding: 16, marginBottom: 12 },
  reviewHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  editButton: { minWidth: 44, minHeight: 40, justifyContent: 'center', alignItems: 'flex-end' },
  editText: { fontSize: 14, fontWeight: '700' },
  reviewItem: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, paddingVertical: 8 },
  reviewSubtotal: { borderTopWidth: 1, marginTop: 4, paddingTop: 12 },
  reviewText: { flex: 1, fontSize: 13, lineHeight: 19 },
  reviewStrong: { fontSize: 14, fontWeight: '700' },
  reviewTotalLabel: { fontSize: 15, fontWeight: '700' },
  reviewTotal: { fontSize: 18, fontWeight: '700' },
  estimate: { borderRadius: 12, padding: 14, marginBottom: 14 },
  loyalty: { borderWidth: 1, borderRadius: 14, padding: 14, marginTop: 8, marginBottom: 14 },
  loyaltySpacer: { height: 10 },
  appliedPromoRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 },
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  presetChip: { minHeight: 36, justifyContent: 'center', borderWidth: 1, borderRadius: 18, paddingHorizontal: 14 },
  presetChipText: { fontSize: 13, fontWeight: '700' },
  estimateTitle: { fontSize: 14, fontWeight: '700' },
  estimateText: { fontSize: 13, lineHeight: 19, marginTop: 4 },
  placeOrder: { marginTop: 10 },
  disclaimer: { fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 14 },
});
