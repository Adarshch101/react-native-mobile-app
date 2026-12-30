import { useEffect, useState } from 'react';
import { Link } from 'expo-router';
import { Alert, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import {
  ActionButton,
  Heading,
  formatDate,
  PageHeader,
  Screen,
  TextField,
  serifFont,
  theme,
} from '../../components/store-ui';
import { emptyAddress, type Address } from '../../store/commerce';
import { useStore } from '../../store/store-context';
import { useAuth } from '../../auth/auth-context';
import { errorMessage } from '../../lib/error-message';
import { signIn, signOut, signUp } from '../../services/auth-api';
import { getProfile, updateProfile } from '../../services/profile-api';
import { listOrders } from '../../services/orders-api';
import { getPushRegistrationCount } from '../../services/product-alerts-api';
import { pushSetupIssue, registerCurrentPushToken, unregisterCurrentPushToken } from '../../services/push-notifications';
import {
  applyReferralCode,
  getLoyaltySummary,
  listLoyaltyTransactions,
  type LoyaltySummary,
  type LoyaltyTransaction,
} from '../../services/loyalty-api';

type ProfileField = Exclude<keyof Address, 'email'>;
type AuthMode = 'sign-in' | 'sign-up';

const profileFields: { key: ProfileField; label: string; keyboardType?: 'phone-pad' }[] = [
  { key: 'fullName', label: 'Name' },
  { key: 'phone', label: 'Phone', keyboardType: 'phone-pad' },
  { key: 'street', label: 'Street address' },
  { key: 'city', label: 'City' },
  { key: 'region', label: 'State / region' },
  { key: 'postalCode', label: 'Postal code' },
];

export default function AccountScreen() {
  const { configured, loading: authLoading, user } = useAuth();
  const isAdmin = Array.isArray(user?.app_metadata.roles) &&
    user.app_metadata.roles.includes('admin');
  const { wishlist, cartCount, resetLocalData } = useStore();
  const [mode, setMode] = useState<AuthMode>('sign-in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [form, setForm] = useState<Address>({ ...emptyAddress });
  const [ordersCount, setOrdersCount] = useState(0);
  const [pushRegistrations, setPushRegistrations] = useState<number | null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  const [profileLoadedFor, setProfileLoadedFor] = useState<string | null>(null);
  const [ordersLoadedFor, setOrdersLoadedFor] = useState<string | null>(null);
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loyaltySummary, setLoyaltySummary] = useState<LoyaltySummary | null>(null);
  const [loyaltyTransactions, setLoyaltyTransactions] = useState<LoyaltyTransaction[]>([]);
  const [loyaltyLoadedFor, setLoyaltyLoadedFor] = useState<string | null>(null);
  const [loyaltyError, setLoyaltyError] = useState('');
  const [loyaltyMessage, setLoyaltyMessage] = useState('');
  const [referralCodeInput, setReferralCodeInput] = useState('');
  const [loyaltyBusy, setLoyaltyBusy] = useState(false);

  useEffect(() => {
    if (!user) return;

    let active = true;
    getProfile()
      .then((profile) => {
        if (active) {
          setForm(profile);
          setProfileLoadedFor(user.id);
          setLoadError('');
        }
      })
      .catch((loadError: unknown) => {
        if (active) {
          setForm({ ...emptyAddress });
          setLoadError(errorMessage(loadError, 'Could not load your profile.'));
          setProfileLoadedFor(user.id);
        }
      });
    listOrders()
      .then((orders) => {
        if (active) {
          setOrdersCount(orders.length);
          setOrdersLoadedFor(user.id);
        }
      })
      .catch((loadError: unknown) => {
        if (active) {
          setLoadError(errorMessage(loadError, 'Could not load your orders.'));
          setOrdersLoadedFor(user.id);
        }
      });
    getPushRegistrationCount()
      .then((count) => {
        if (active) setPushRegistrations(count);
      })
      .catch((loadError: unknown) => {
        if (active) setLoadError(errorMessage(loadError, 'Could not load notification settings.'));
      });
    getLoyaltySummary()
      .then((summary) => {
        if (!active) return undefined;
        setLoyaltySummary(summary);
        setLoyaltyLoadedFor(user.id);
        setLoyaltyError('');
        return listLoyaltyTransactions();
      })
      .then((transactions) => {
        if (active && transactions) setLoyaltyTransactions(transactions);
      })
      .catch((loyaltyLoadError: unknown) => {
        if (active) {
          setLoyaltyError(errorMessage(loyaltyLoadError, 'Could not load your rewards.'));
          setLoyaltyLoadedFor(user.id);
        }
      });

    return () => {
      active = false;
    };
  }, [user]);

  const submitAuth = async () => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      if (mode === 'sign-up') {
        const result = await signUp(email.trim(), password, name.trim());
        if (!result.session) {
          setMessage('Account created. Check your email to confirm it, then sign in.');
        }
      } else {
        await signIn(email.trim(), password);
      }
    } catch (authError) {
      setError(errorMessage(authError, 'Authentication failed.'));
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const saved = await updateProfile({ ...form, email: user?.email ?? '' });
      setForm(saved);
      setMessage('Your profile was saved to your account.');
    } catch (saveError) {
      setError(errorMessage(saveError, 'Could not save your profile.'));
    } finally {
      setBusy(false);
    }
  };

  const confirmClear = () => {
    Alert.alert(
      'Clear local shopping data?',
      'This removes your cart and wishlist from this device. Your Supabase profile and orders will not be deleted.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear data',
          style: 'destructive',
          onPress: () => {
            resetLocalData()
              .then(() => setMessage('Local cart and wishlist were cleared.'))
              .catch(() => setError('Could not clear local shopping data. Please try again.'));
          },
        },
      ],
    );
  };

  const handleSignOut = async () => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await unregisterCurrentPushToken();
      await signOut();
    } catch (signOutError) {
      setError(errorMessage(signOutError, 'Could not sign out.'));
    } finally {
      setBusy(false);
    }
  };

  const enablePush = async () => {
    setPushBusy(true);
    setError('');
    setMessage('');
    try {
      await registerCurrentPushToken();
      setPushRegistrations(await getPushRegistrationCount());
      setMessage('Product push notifications are enabled on this device.');
    } catch (pushError) {
      setError(errorMessage(pushError, 'Could not enable push notifications.'));
    } finally {
      setPushBusy(false);
    }
  };

  const disablePush = async () => {
    setPushBusy(true);
    setError('');
    setMessage('');
    try {
      await unregisterCurrentPushToken();
      setPushRegistrations(await getPushRegistrationCount());
      setMessage('Push notifications were removed from this device.');
    } catch (pushError) {
      setError(errorMessage(pushError, 'Could not remove this device’s push registration.'));
    } finally {
      setPushBusy(false);
    }
  };

  const submitReferralCode = async () => {
    setLoyaltyBusy(true);
    setLoyaltyError('');
    setLoyaltyMessage('');
    try {
      await applyReferralCode(referralCodeInput);
      setReferralCodeInput('');
      setLoyaltyMessage('Referral code applied. Your bonus points arrive after your first order’s return window.');
      try {
        const [summary, transactions] = await Promise.all([
          getLoyaltySummary(),
          listLoyaltyTransactions(),
        ]);
        setLoyaltySummary(summary);
        setLoyaltyTransactions(transactions);
        setLoyaltyLoadedFor(user?.id ?? null);
      } catch (refreshError) {
        setLoyaltyError(errorMessage(refreshError, 'The code was applied, but your rewards could not be refreshed.'));
      }
    } catch (applyError) {
      setLoyaltyError(errorMessage(applyError, 'Could not apply that referral code.'));
    } finally {
      setLoyaltyBusy(false);
    }
  };

  const shareReferralCode = async () => {
    if (!loyaltySummary) return;
    try {
      await Share.share({
        message: `Join me at Goodkind with referral code ${loyaltySummary.referralCode}. We both get ${loyaltySummary.referralBonusPoints} points after your first order's return window.`,
      });
    } catch (shareError) {
      setLoyaltyError(errorMessage(shareError, 'Could not share your referral code.'));
    }
  };

  const visibleLoyalty = loyaltyLoadedFor === user?.id ? loyaltySummary : null;

  return (
    <Screen edges={['top', 'left', 'right']} keyboardAware>
      <PageHeader subtitle={user ? 'Your account and delivery details.' : 'Sign in to manage your account.'} />
      <Heading
        kicker="YOUR LITTLE CORNER"
        title={user ? 'Your account.' : 'Welcome to goodkind.'}
        description={
          user
            ? 'Your profile and order history are securely linked to your Supabase account.'
            : 'Create an account or sign in to save delivery details, place orders, and leave verified reviews.'
        }
      />

      {authLoading ? (
        <View style={styles.card}><Text style={styles.helpText}>Checking your sign-in…</Text></View>
      ) : !user ? (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>{mode === 'sign-in' ? 'Sign in' : 'Create your account'}</Text>
          {!configured ? (
            <Text style={styles.error}>
              Add your Supabase URL and anon key to `.env` before using authentication.
            </Text>
          ) : null}
          {mode === 'sign-up' ? (
            <TextField
              label="Name"
              value={name}
              onChangeText={setName}
              autoCapitalize="words"
              autoComplete="name"
            />
          ) : null}
          <TextField
            label="Email"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
          />
          <TextField
            label="Password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            autoComplete={mode === 'sign-up' ? 'new-password' : 'current-password'}
          />
          {message ? <Text style={styles.success}>{message}</Text> : null}
          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
          <ActionButton
            title={busy ? 'Please wait…' : mode === 'sign-in' ? 'Sign in' : 'Create account'}
            onPress={submitAuth}
            disabled={!configured || busy}
          />
          <Pressable
            accessibilityRole="link"
            onPress={() => {
              setMode(mode === 'sign-in' ? 'sign-up' : 'sign-in');
              setMessage('');
              setError('');
            }}
            style={styles.switchModeButton}
          >
            <Text style={styles.switchMode}>
              {mode === 'sign-in' ? 'New here? Create an account' : 'Already have an account? Sign in'}
            </Text>
          </Pressable>
        </View>
      ) : (
        <>
          {loadError ? <Text accessibilityRole="alert" style={styles.error}>{loadError}</Text> : null}
          {profileLoadedFor !== user.id ? (
            <View style={styles.card}><Text style={styles.helpText}>Loading your profile…</Text></View>
          ) : null}
          <View style={styles.stats}>
            <Stat label="Orders" value={ordersLoadedFor === user.id ? ordersCount : 0} />
            <Stat label="Saved" value={wishlist.length} />
            <Stat label="In cart" value={cartCount} />
          </View>
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Goodkind rewards</Text>
            {loyaltyError ? <Text accessibilityRole="alert" style={styles.error}>{loyaltyError}</Text> : null}
            {!visibleLoyalty ? (
              <Text style={styles.helpText}>
                {loyaltyLoadedFor === user.id ? 'Rewards are temporarily unavailable.' : 'Loading your rewards…'}
              </Text>
            ) : (
              <>
                <Text style={styles.pointsBalance}>{visibleLoyalty.balance.toLocaleString()} points</Text>
                <Text style={styles.helpText}>
                  Earn {visibleLoyalty.pointsPerDollar} point per $1 spent. Redeem {visibleLoyalty.pointsPerDollarOff} points for $1 off, up to {visibleLoyalty.maxRedemptionPercent}% of your subtotal.
                </Text>
                <Text style={styles.referralLabel}>Your invite code</Text>
                <Text selectable style={styles.referralCode}>{visibleLoyalty.referralCode}</Text>
                <Text style={styles.helpSmall}>
                  You and a new customer each receive {visibleLoyalty.referralBonusPoints} points after their first delivered order’s {visibleLoyalty.returnWindowDays}-day return window.
                </Text>
                <View style={styles.spacer} />
                <ActionButton title="Share invite code" onPress={() => void shareReferralCode()} secondary />
                {visibleLoyalty.referralApplied ? (
                  <Text style={styles.success}>A referral code is linked to your account.</Text>
                ) : ordersLoadedFor === user.id && ordersCount === 0 ? (
                  <>
                    <View style={styles.spacer} />
                    <TextField
                      label="Have an invite code?"
                      value={referralCodeInput}
                      onChangeText={setReferralCodeInput}
                      autoCapitalize="characters"
                      maxLength={16}
                      placeholder="Enter a friend’s code"
                    />
                    <ActionButton
                      title={loyaltyBusy ? 'Applying…' : 'Apply invite code'}
                      onPress={() => void submitReferralCode()}
                      disabled={loyaltyBusy || !referralCodeInput.trim()}
                    />
                  </>
                ) : null}
                {loyaltyMessage ? <Text style={styles.success}>{loyaltyMessage}</Text> : null}
                {loyaltyTransactions.length ? (
                  <View style={styles.rewardHistory}>
                    <Text style={styles.referralLabel}>Recent points activity</Text>
                    {loyaltyTransactions.map((transaction) => (
                      <View key={transaction.id} style={styles.rewardRow}>
                        <View style={styles.rewardCopy}>
                          <Text style={styles.rewardName}>{loyaltyTransactionLabel(transaction.transactionType)}</Text>
                          <Text style={styles.helpSmall}>{formatDate(transaction.createdAt)}</Text>
                        </View>
                        <Text style={styles.rewardPoints}>
                          {transaction.pointsDelta > 0 ? '+' : ''}{transaction.pointsDelta.toLocaleString()}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : null}
              </>
            )}
          </View>
          {profileLoadedFor === user.id ? <View style={styles.card}>
            <Text style={styles.sectionTitle}>Contact & delivery details</Text>
            <TextField label="Email" value={user.email ?? ''} editable={false} keyboardType="email-address" />
            {profileFields.map((field) => (
              <TextField
                key={field.key}
                label={field.label}
                value={form[field.key]}
                onChangeText={(value) => {
                  setForm((current) => ({ ...current, [field.key]: value }));
                  setMessage('');
                  setError('');
                }}
                keyboardType={field.keyboardType ?? 'default'}
                autoCapitalize="words"
              />
            ))}
            {message ? <Text style={styles.success}>{message}</Text> : null}
            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
            <ActionButton title={busy ? 'Please wait…' : 'Save my details'} onPress={save} disabled={busy} />
          </View> : null}
          <View style={styles.help}>
            <Text style={styles.sectionTitle}>Need a hand?</Text>
            <Text style={styles.helpText}>Questions about an order or a product? We’re happy to help.</Text>
            <Text selectable style={styles.email}>hello@goodkind.studio</Text>
            <Text style={styles.helpSmall}>Support details shown here are sample store content.</Text>
          </View>
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Product notifications</Text>
            {pushSetupIssue() ? (
              <Text style={styles.helpText}>{pushSetupIssue()}</Text>
            ) : (
              <Text style={styles.helpText}>
                {pushRegistrations === null
                  ? 'Checking your notification settings…'
                  : `${pushRegistrations} device${pushRegistrations === 1 ? '' : 's'} registered for price and restock alerts.`}
              </Text>
            )}
            {pushSetupIssue() ? (
              <Text style={styles.helpSmall}>
                Remote push alerts require a physical-device development build; Expo Go does not support Android remote push. Notification permission is requested only when you enable this feature.
              </Text>
            ) : null}
            <View style={styles.spacer} />
            <ActionButton
              title={pushBusy ? 'Please wait…' : 'Enable notifications on this device'}
              onPress={enablePush}
              disabled={pushBusy || Boolean(pushSetupIssue())}
            />
            <View style={styles.spacer} />
            <ActionButton
              title="Remove this device’s notification token"
              onPress={disablePush}
              secondary
              disabled={pushBusy || Boolean(pushSetupIssue()) || pushRegistrations === 0}
            />
            <View style={styles.spacer} />
            <Text style={styles.helpSmall}>Your product alert subscriptions are stored in your account. Signing out removes this device’s token.</Text>
          </View>
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Account settings</Text>
            {isAdmin ? (
              <Link href="/admin" asChild>
                <Pressable accessibilityRole="button" style={styles.adminLinkButton}>
                  <Text style={styles.adminLink}>Open store admin tools →</Text>
                </Pressable>
              </Link>
            ) : null}
            <ActionButton title="Sign out" onPress={handleSignOut} secondary disabled={busy} />
            <View style={styles.spacer} />
            <ActionButton title="Clear local shopping data" onPress={confirmClear} secondary />
          </View>
        </>
      )}
    </Screen>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function loyaltyTransactionLabel(type: LoyaltyTransaction['transactionType']) {
  switch (type) {
    case 'order_earned':
      return 'Order reward';
    case 'referral_inviter':
      return 'Friend referral';
    case 'referral_new_customer':
      return 'Referral welcome bonus';
    case 'redemption':
      return 'Points redeemed';
    case 'redemption_refund':
      return 'Points returned';
  }
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  stat: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: theme.white,
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 14,
    paddingVertical: 14,
  },
  statValue: { color: theme.green, fontFamily: serifFont, fontSize: 24 },
  statLabel: { color: theme.muted, fontSize: 12, marginTop: 3 },
  card: {
    backgroundColor: theme.white,
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
  },
  sectionTitle: { color: theme.ink, fontFamily: serifFont, fontSize: 19, marginBottom: 12 },
  pointsBalance: { color: theme.green, fontFamily: serifFont, fontSize: 26, marginBottom: 6 },
  referralLabel: { color: theme.ink, fontSize: 13, fontWeight: '700', marginTop: 14 },
  referralCode: { color: theme.green, fontSize: 20, fontWeight: '700', letterSpacing: 2, marginTop: 6 },
  rewardHistory: { borderTopWidth: 1, borderTopColor: theme.line, marginTop: 14, paddingTop: 4 },
  rewardRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: theme.line, paddingVertical: 6 },
  rewardCopy: { flex: 1 },
  rewardName: { color: theme.ink, fontSize: 13, fontWeight: '600' },
  rewardPoints: { color: theme.green, fontSize: 14, fontWeight: '700', marginLeft: 10 },
  success: { color: theme.green, fontSize: 13, lineHeight: 19, marginTop: 6, marginBottom: 10 },
  error: { color: theme.danger, fontSize: 13, lineHeight: 19, marginBottom: 10 },
  switchModeButton: { minHeight: 44, justifyContent: 'center', alignItems: 'center', marginTop: 6 },
  switchMode: { color: theme.green, fontSize: 14, fontWeight: '700', textAlign: 'center' },
  help: { backgroundColor: theme.paleGreen, borderRadius: 16, padding: 16, marginBottom: 14 },
  helpText: { color: theme.muted, fontSize: 13, lineHeight: 19 },
  email: { color: theme.green, fontSize: 14, fontWeight: '700', marginTop: 10 },
  helpSmall: { color: theme.muted, fontSize: 12, lineHeight: 17, marginTop: 6 },
  adminLinkButton: { minHeight: 44, justifyContent: 'center', marginBottom: 8 },
  adminLink: { color: theme.green, fontSize: 14, fontWeight: '700' },
  spacer: { height: 10 },
});
