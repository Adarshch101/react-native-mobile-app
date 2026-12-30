import { useCallback, useEffect, useState } from 'react';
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
} from '../../components/store-ui';
import { ChangeEmailCard, ChangePasswordCard } from '../../components/account-forms';
import { useToast } from '../../components/toast';
import { emptyAddress, type Address } from '../../store/commerce';
import { CURRENCY_OPTIONS } from '../../store/currency';
import { THEME_OPTIONS, usePreferences } from '../../store/preferences-context';
import { useStore } from '../../store/store-context';
import { useAuth } from '../../auth/auth-context';
import { errorMessage } from '../../lib/error-message';
import {
  deleteAccount,
  sendPasswordReset,
  signIn,
  signInWithMagicLink,
  signInWithOAuth,
  signOut,
  signUp,
} from '../../services/auth-api';
import { getUnreadNotificationCount } from '../../services/notifications-api';
import { getProfile, updateProfile } from '../../services/profile-api';
import { getOrdersCount } from '../../services/orders-api';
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
type AuthMode = 'sign-in' | 'sign-up' | 'forgot' | 'magic-link';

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
  const { colors, currency, setCurrency, themePreference, setThemePreference } = usePreferences();
  const { showToast } = useToast();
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
  const [refreshing, setRefreshing] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loyaltySummary, setLoyaltySummary] = useState<LoyaltySummary | null>(null);
  const [loyaltyTransactions, setLoyaltyTransactions] = useState<LoyaltyTransaction[]>([]);
  const [loyaltyLoadedFor, setLoyaltyLoadedFor] = useState<string | null>(null);
  const [loyaltyError, setLoyaltyError] = useState('');
  const [loyaltyMessage, setLoyaltyMessage] = useState('');
  const [referralCodeInput, setReferralCodeInput] = useState('');
  const [loyaltyBusy, setLoyaltyBusy] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  const loadAccountData = useCallback(async () => {
    if (!user) {
      setRefreshing(false);
      return;
    }
    try {
      const [profileResult, countResult, pushResult, loyaltyResult, unreadResult] = await Promise.allSettled([
        getProfile(),
        getOrdersCount(),
        getPushRegistrationCount(),
        getLoyaltySummary().then(async (summary) => ({
          summary,
          transactions: await listLoyaltyTransactions(),
        })),
        getUnreadNotificationCount(),
      ]);
      if (unreadResult.status === 'fulfilled') setUnreadCount(unreadResult.value);

      if (profileResult.status === 'fulfilled') {
        setForm(profileResult.value);
        setLoadError('');
      } else {
        setForm({ ...emptyAddress });
        setLoadError(errorMessage(profileResult.reason, 'Could not load your profile.'));
      }
      setProfileLoadedFor(user.id);

      if (countResult.status === 'fulfilled') {
        setOrdersCount(countResult.value);
      }
      setOrdersLoadedFor(user.id);

      if (pushResult.status === 'fulfilled') {
        setPushRegistrations(pushResult.value);
      }

      if (loyaltyResult.status === 'fulfilled') {
        setLoyaltySummary(loyaltyResult.value.summary);
        setLoyaltyTransactions(loyaltyResult.value.transactions);
        setLoyaltyError('');
      } else {
        setLoyaltyError(errorMessage(loyaltyResult.reason, 'Could not load your rewards.'));
      }
      setLoyaltyLoadedFor(user.id);
    } finally {
      setRefreshing(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) return loadAccountData();
      return undefined;
    });
    return () => {
      cancelled = true;
    };
  }, [loadAccountData, user]);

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
      } else if (mode === 'forgot') {
        if (!email.trim()) throw new Error('Enter your email address first.');
        await sendPasswordReset(email.trim());
        setMessage('Password reset link sent. Check your inbox.');
      } else if (mode === 'magic-link') {
        if (!email.trim()) throw new Error('Enter your email address first.');
        await signInWithMagicLink(email.trim());
        setMessage('Magic sign-in link sent. Check your inbox to open the app.');
      } else {
        await signIn(email.trim(), password);
      }
    } catch (authError) {
      setError(errorMessage(authError, 'Authentication failed.'));
    } finally {
      setBusy(false);
    }
  };

  const confirmDeleteAccount = () => {
    Alert.alert(
      'Delete your account?',
      'This permanently deletes your account, orders, saved addresses, and rewards. This action cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete forever',
          style: 'destructive',
          onPress: () => {
            setBusy(true);
            setError('');
            deleteAccount()
              .then(() => showToast('Your account was deleted.'))
              .catch((err: unknown) => setError(errorMessage(err, 'Could not delete account.')))
              .finally(() => setBusy(false));
          },
        },
      ],
    );
  };

  const handleOAuth = async (provider: 'google' | 'apple') => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await signInWithOAuth(provider);
    } catch (oauthError) {
      setError(errorMessage(oauthError, `Could not sign in with ${provider}.`));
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
      showToast('Profile saved.');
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

  const preferencesCard = (
    <View style={[styles.card, { backgroundColor: colors.white, borderColor: colors.line }]}>
      <Text style={[styles.sectionTitle, { color: colors.ink }]}>Display & currency</Text>
      <Text style={[styles.prefLabel, { color: colors.muted }]}>Appearance</Text>
      <View style={styles.chipRow}>
        {THEME_OPTIONS.map((option) => {
          const selected = themePreference === option.value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => {
                setThemePreference(option.value);
                showToast(`Theme set to ${option.label}.`);
              }}
              style={[
                styles.chip,
                styles.themeChip,
                { backgroundColor: colors.paper, borderColor: colors.line },
                selected && { backgroundColor: colors.green, borderColor: colors.green },
              ]}
            >
              <View
                style={[
                  styles.themeSwatch,
                  {
                    backgroundColor: option.swatch,
                    borderColor: selected ? '#FFFFFF' : 'rgba(0,0,0,0.18)',
                  },
                ]}
              />
              <Text
                style={[
                  styles.chipText,
                  { color: colors.ink },
                  selected && { color: colors.isDark ? '#141714' : '#FFFFFF' },
                ]}
              >
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={[styles.prefLabel, { color: colors.muted, marginTop: 14 }]}>Currency (display estimate)</Text>
      <View style={styles.chipRow}>
        {CURRENCY_OPTIONS.map((option) => {
          const selected = currency === option.code;
          return (
            <Pressable
              key={option.code}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => {
                setCurrency(option.code);
                showToast(`Prices shown in ${option.code}.`);
              }}
              style={[
                styles.chip,
                { backgroundColor: colors.paper, borderColor: colors.line },
                selected && { backgroundColor: colors.green, borderColor: colors.green },
              ]}
            >
              <Text
                style={[
                  styles.chipText,
                  { color: colors.ink },
                  selected && { color: colors.isDark ? '#141714' : '#FFFFFF' },
                ]}
              >
                {option.symbol} {option.code}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={[styles.helpSmall, { color: colors.muted }]}>
        Orders settle in USD; other currencies use estimated display conversion rates.
      </Text>
    </View>
  );

  return (
    <Screen
      edges={['top', 'left', 'right']}
      keyboardAware
      refreshing={refreshing}
      onRefresh={() => {
        if (!user) return;
        setRefreshing(true);
        void loadAccountData();
      }}
    >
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
        <View style={[styles.card, { backgroundColor: colors.white, borderColor: colors.line }]}>
          <Text style={[styles.helpText, { color: colors.muted }]}>Checking your sign-in…</Text>
        </View>
      ) : !user ? (
        <>
          <View style={[styles.card, { backgroundColor: colors.white, borderColor: colors.line }]}>
            <Text style={[styles.sectionTitle, { color: colors.ink }]}>
              {mode === 'sign-in'
                ? 'Sign in'
                : mode === 'sign-up'
                  ? 'Create your account'
                  : mode === 'forgot'
                    ? 'Reset your password'
                    : 'Sign in with magic link'}
            </Text>
            {!configured ? (
              <Text style={[styles.error, { color: colors.danger }]}>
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
            {mode === 'sign-in' || mode === 'sign-up' ? (
              <TextField
                label="Password"
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoCapitalize="none"
                autoComplete={mode === 'sign-up' ? 'new-password' : 'current-password'}
              />
            ) : null}
            {message ? <Text style={[styles.success, { color: colors.green }]}>{message}</Text> : null}
            {error ? <Text accessibilityRole="alert" style={[styles.error, { color: colors.danger }]}>{error}</Text> : null}
            <ActionButton
              title={
                busy
                  ? 'Please wait…'
                  : mode === 'sign-in'
                    ? 'Sign in'
                    : mode === 'sign-up'
                      ? 'Create account'
                      : mode === 'forgot'
                        ? 'Send reset link'
                        : 'Send magic link'
              }
              onPress={() => void submitAuth()}
              disabled={!configured || busy}
            />

            {mode === 'sign-in' ? (
              <>
                <View style={styles.authLinksRow}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      setMode('forgot');
                      setMessage('');
                      setError('');
                    }}
                    style={styles.inlineLink}
                  >
                    <Text style={[styles.inlineLinkText, { color: colors.green }]}>Forgot password?</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      setMode('magic-link');
                      setMessage('');
                      setError('');
                    }}
                    style={styles.inlineLink}
                  >
                    <Text style={[styles.inlineLinkText, { color: colors.green }]}>Email magic link</Text>
                  </Pressable>
                </View>

                <View style={[styles.dividerRow, { borderTopColor: colors.line }]}>
                  <Text style={[styles.helpSmall, { color: colors.muted, textAlign: 'center' }]}>
                    Or continue with
                  </Text>
                </View>
                <View style={styles.oauthRow}>
                  <View style={styles.oauthBtn}>
                    <ActionButton
                      title="Google"
                      onPress={() => void handleOAuth('google')}
                      secondary
                      disabled={!configured || busy}
                    />
                  </View>
                  <View style={styles.oauthBtn}>
                    <ActionButton
                      title="Apple"
                      onPress={() => void handleOAuth('apple')}
                      secondary
                      disabled={!configured || busy}
                    />
                  </View>
                </View>
              </>
            ) : null}

            <Pressable
              accessibilityRole="link"
              onPress={() => {
                setMode(mode === 'sign-in' ? 'sign-up' : 'sign-in');
                setMessage('');
                setError('');
              }}
              style={styles.switchModeButton}
            >
              <Text style={[styles.switchMode, { color: colors.green }]}>
                {mode === 'sign-in' ? 'New here? Create an account' : 'Back to sign in'}
              </Text>
            </Pressable>
          </View>
          {preferencesCard}
        </>
      ) : (
        <>
          {loadError ? <Text accessibilityRole="alert" style={[styles.error, { color: colors.danger }]}>{loadError}</Text> : null}
          {profileLoadedFor !== user.id ? (
            <View style={[styles.card, { backgroundColor: colors.white, borderColor: colors.line }]}>
              <Text style={[styles.helpText, { color: colors.muted }]}>Loading your profile…</Text>
            </View>
          ) : null}
          <View style={styles.stats}>
            <Link href="/orders" asChild>
              <Pressable accessibilityRole="button" style={StyleSheet.flatten([styles.stat, { backgroundColor: colors.white, borderColor: colors.line }])}>
                <Text style={[styles.statValue, { color: colors.green }]}>{ordersLoadedFor === user.id ? ordersCount : 0}</Text>
                <Text style={[styles.statLabel, { color: colors.muted }]}>Orders</Text>
              </Pressable>
            </Link>
            <Link href="/wishlist" asChild>
              <Pressable accessibilityRole="button" style={StyleSheet.flatten([styles.stat, { backgroundColor: colors.white, borderColor: colors.line }])}>
                <Text style={[styles.statValue, { color: colors.green }]}>{wishlist.length}</Text>
                <Text style={[styles.statLabel, { color: colors.muted }]}>Saved</Text>
              </Pressable>
            </Link>
            <Link href="/cart" asChild>
              <Pressable accessibilityRole="button" style={StyleSheet.flatten([styles.stat, { backgroundColor: colors.white, borderColor: colors.line }])}>
                <Text style={[styles.statValue, { color: colors.green }]}>{cartCount}</Text>
                <Text style={[styles.statLabel, { color: colors.muted }]}>In cart</Text>
              </Pressable>
            </Link>
          </View>

          <View style={[styles.card, { backgroundColor: colors.white, borderColor: colors.line }]}>
            <Text style={[styles.sectionTitle, { color: colors.ink }]}>Quick links</Text>
            <Link href="/orders" asChild>
              <Pressable accessibilityRole="button" style={StyleSheet.flatten([styles.menuRow, { borderBottomColor: colors.line }])}>
                <Text style={[styles.menuText, { color: colors.ink }]}>Your orders</Text>
                <Text style={[styles.menuArrow, { color: colors.green }]}>→</Text>
              </Pressable>
            </Link>
            <Link href="/addresses" asChild>
              <Pressable accessibilityRole="button" style={StyleSheet.flatten([styles.menuRow, { borderBottomColor: colors.line }])}>
                <Text style={[styles.menuText, { color: colors.ink }]}>Saved addresses</Text>
                <Text style={[styles.menuArrow, { color: colors.green }]}>→</Text>
              </Pressable>
            </Link>
            <Link href="/alerts" asChild>
              <Pressable accessibilityRole="button" style={StyleSheet.flatten([styles.menuRow, { borderBottomColor: colors.line }])}>
                <Text style={[styles.menuText, { color: colors.ink }]}>Price & restock alerts</Text>
                <Text style={[styles.menuArrow, { color: colors.green }]}>→</Text>
              </Pressable>
            </Link>
            <Link href="/notifications" asChild>
              <Pressable accessibilityRole="button" style={StyleSheet.flatten([styles.menuRow, styles.menuRowLast])}>
                <Text style={[styles.menuText, { color: colors.ink }]}>
                  Notifications{unreadCount ? ` (${unreadCount} unread)` : ''}
                </Text>
                <Text style={[styles.menuArrow, { color: colors.green }]}>→</Text>
              </Pressable>
            </Link>
          </View>

          {preferencesCard}

          <View style={[styles.card, { backgroundColor: colors.white, borderColor: colors.line }]}>
            <Text style={[styles.sectionTitle, { color: colors.ink }]}>Goodkind rewards</Text>
            {loyaltyError ? <Text accessibilityRole="alert" style={[styles.error, { color: colors.danger }]}>{loyaltyError}</Text> : null}
            {!visibleLoyalty ? (
              <Text style={[styles.helpText, { color: colors.muted }]}>
                {loyaltyLoadedFor === user.id ? 'Rewards are temporarily unavailable.' : 'Loading your rewards…'}
              </Text>
            ) : (
              <>
                <Text style={[styles.pointsBalance, { color: colors.green }]}>{visibleLoyalty.balance.toLocaleString()} points</Text>
                <Text style={[styles.helpText, { color: colors.muted }]}>
                  Earn {visibleLoyalty.pointsPerDollar} point per $1 spent. Redeem {visibleLoyalty.pointsPerDollarOff} points for $1 off, up to {visibleLoyalty.maxRedemptionPercent}% of your subtotal.
                </Text>
                <Text style={[styles.referralLabel, { color: colors.ink }]}>Your invite code</Text>
                <Text selectable style={[styles.referralCode, { color: colors.green }]}>{visibleLoyalty.referralCode}</Text>
                <Text style={[styles.helpSmall, { color: colors.muted }]}>
                  You and a new customer each receive {visibleLoyalty.referralBonusPoints} points after their first delivered order’s {visibleLoyalty.returnWindowDays}-day return window.
                </Text>
                <View style={styles.spacer} />
                <ActionButton title="Share invite code" onPress={() => void shareReferralCode()} secondary />
                {visibleLoyalty.referralApplied ? (
                  <Text style={[styles.success, { color: colors.green }]}>A referral code is linked to your account.</Text>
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
                {loyaltyMessage ? <Text style={[styles.success, { color: colors.green }]}>{loyaltyMessage}</Text> : null}
                {loyaltyTransactions.length ? (
                  <View style={[styles.rewardHistory, { borderTopColor: colors.line }]}>
                    <Text style={[styles.referralLabel, { color: colors.ink }]}>Recent points activity</Text>
                    {loyaltyTransactions.map((transaction) => (
                      <View key={transaction.id} style={[styles.rewardRow, { borderBottomColor: colors.line }]}>
                        <View style={styles.rewardCopy}>
                          <Text style={[styles.rewardName, { color: colors.ink }]}>{loyaltyTransactionLabel(transaction.transactionType)}</Text>
                          <Text style={[styles.helpSmall, { color: colors.muted }]}>{formatDate(transaction.createdAt)}</Text>
                        </View>
                        <Text style={[styles.rewardPoints, { color: colors.green }]}>
                          {transaction.pointsDelta > 0 ? '+' : ''}{transaction.pointsDelta.toLocaleString()}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : null}
              </>
            )}
          </View>
          {profileLoadedFor === user.id ? (
            <View style={[styles.card, { backgroundColor: colors.white, borderColor: colors.line }]}>
              <Text style={[styles.sectionTitle, { color: colors.ink }]}>Contact & delivery details</Text>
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
              {message ? <Text style={[styles.success, { color: colors.green }]}>{message}</Text> : null}
              {error ? <Text accessibilityRole="alert" style={[styles.error, { color: colors.danger }]}>{error}</Text> : null}
              <ActionButton title={busy ? 'Please wait…' : 'Save my details'} onPress={() => void save()} disabled={busy} />
            </View>
          ) : null}
          <View style={[styles.help, { backgroundColor: colors.paleGreen }]}>
            <Text style={[styles.sectionTitle, { color: colors.ink }]}>Need a hand?</Text>
            <Text style={[styles.helpText, { color: colors.muted }]}>Questions about an order or a product? We’re happy to help.</Text>
            <Text selectable style={[styles.email, { color: colors.green }]}>hello@goodkind.studio</Text>
            <Text style={[styles.helpSmall, { color: colors.muted }]}>Support details shown here are sample store content.</Text>
          </View>
          <View style={[styles.card, { backgroundColor: colors.white, borderColor: colors.line }]}>
            <Text style={[styles.sectionTitle, { color: colors.ink }]}>Product notifications</Text>
            {pushSetupIssue() ? (
              <Text style={[styles.helpText, { color: colors.muted }]}>{pushSetupIssue()}</Text>
            ) : (
              <Text style={[styles.helpText, { color: colors.muted }]}>
                {pushRegistrations === null
                  ? 'Checking your notification settings…'
                  : `${pushRegistrations} device${pushRegistrations === 1 ? '' : 's'} registered for price and restock alerts.`}
              </Text>
            )}
            {pushSetupIssue() ? (
              <Text style={[styles.helpSmall, { color: colors.muted }]}>
                Remote push alerts require a physical-device development build; Expo Go does not support Android remote push. Notification permission is requested only when you enable this feature.
              </Text>
            ) : null}
            <View style={styles.spacer} />
            <ActionButton
              title={pushBusy ? 'Please wait…' : 'Enable notifications on this device'}
              onPress={() => void enablePush()}
              disabled={pushBusy || Boolean(pushSetupIssue())}
            />
            <View style={styles.spacer} />
            <ActionButton
              title="Remove this device’s notification token"
              onPress={() => void disablePush()}
              secondary
              disabled={pushBusy || Boolean(pushSetupIssue()) || pushRegistrations === 0}
            />
            <View style={styles.spacer} />
            <Text style={[styles.helpSmall, { color: colors.muted }]}>Your product alert subscriptions are stored in your account. Signing out removes this device’s token.</Text>
          </View>
          <ChangeEmailCard currentEmail={user.email ?? ''} />
          <ChangePasswordCard />
          <View style={[styles.card, { backgroundColor: colors.white, borderColor: colors.line }]}>
            <Text style={[styles.sectionTitle, { color: colors.ink }]}>Account settings</Text>
            {isAdmin ? (
              <Link href="/admin" asChild>
                <Pressable accessibilityRole="button" style={styles.adminLinkButton}>
                  <Text style={[styles.adminLink, { color: colors.green }]}>Open store admin tools →</Text>
                </Pressable>
              </Link>
            ) : null}
            <ActionButton title="Sign out" onPress={() => void handleSignOut()} secondary disabled={busy} />
            <View style={styles.spacer} />
            <ActionButton title="Clear local shopping data" onPress={confirmClear} secondary />
            <View style={styles.spacer} />
            <Pressable
              accessibilityRole="button"
              onPress={confirmDeleteAccount}
              disabled={busy}
              style={styles.deleteAccountBtn}
            >
              <Text style={[styles.deleteAccountText, { color: colors.danger }]}>Delete my account</Text>
            </Pressable>
          </View>
        </>
      )}
    </Screen>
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
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 14,
  },
  statValue: { fontFamily: serifFont, fontSize: 24 },
  statLabel: { fontSize: 12, marginTop: 3 },
  card: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
  },
  sectionTitle: { fontFamily: serifFont, fontSize: 19, marginBottom: 12 },
  prefLabel: { fontSize: 12.5, fontWeight: '700', marginBottom: 8 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 38,
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 19,
    paddingHorizontal: 14,
  },
  themeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 12,
  },
  themeSwatch: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 1,
  },
  chipText: { fontSize: 13, fontWeight: '600' },
  menuRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  menuRowLast: { borderBottomWidth: 0 },
  menuText: { fontSize: 15, fontWeight: '600' },
  menuArrow: { fontSize: 18 },
  authLinksRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  inlineLink: { minHeight: 36, justifyContent: 'center' },
  inlineLinkText: { fontSize: 13, fontWeight: '700' },
  dividerRow: {
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: 14,
    paddingTop: 12,
    marginBottom: 10,
  },
  oauthRow: { flexDirection: 'row', gap: 10 },
  oauthBtn: { flex: 1 },
  pointsBalance: { fontFamily: serifFont, fontSize: 26, marginBottom: 6 },
  referralLabel: { fontSize: 13, fontWeight: '700', marginTop: 14 },
  referralCode: { fontSize: 20, fontWeight: '700', letterSpacing: 2, marginTop: 6 },
  rewardHistory: { borderTopWidth: 1, marginTop: 14, paddingTop: 4 },
  rewardRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, paddingVertical: 6 },
  rewardCopy: { flex: 1 },
  rewardName: { fontSize: 13, fontWeight: '600' },
  rewardPoints: { fontSize: 14, fontWeight: '700', marginLeft: 10 },
  success: { fontSize: 13, lineHeight: 19, marginTop: 6, marginBottom: 10 },
  error: { fontSize: 13, lineHeight: 19, marginBottom: 10 },
  switchModeButton: { minHeight: 44, justifyContent: 'center', alignItems: 'center', marginTop: 6 },
  switchMode: { fontSize: 14, fontWeight: '700', textAlign: 'center' },
  help: { borderRadius: 16, padding: 16, marginBottom: 14 },
  helpText: { fontSize: 13, lineHeight: 19 },
  email: { fontSize: 14, fontWeight: '700', marginTop: 10 },
  helpSmall: { fontSize: 12, lineHeight: 17, marginTop: 6 },
  adminLinkButton: { minHeight: 44, justifyContent: 'center', marginBottom: 8 },
  adminLink: { fontSize: 14, fontWeight: '700' },
  deleteAccountBtn: { minHeight: 44, justifyContent: 'center', alignItems: 'center', marginTop: 4 },
  deleteAccountText: { fontSize: 13.5, fontWeight: '700' },
  spacer: { height: 10 },
});
