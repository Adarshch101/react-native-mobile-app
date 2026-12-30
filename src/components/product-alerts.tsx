import { Link } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Product } from '../data/products';
import { errorMessage } from '../lib/error-message';
import { useAuth } from '../auth/auth-context';
import { usePreferences } from '../store/preferences-context';
import {
  deleteProductAlert,
  getProductAlert,
  getPushRegistrationCount,
  saveProductAlert,
} from '../services/product-alerts-api';
import { ActionButton, TextField } from './store-ui';

const DISCOUNT_PRESETS = [10, 20, 30];

export function ProductAlertControls({ product }: { product: Product }) {
  const { user } = useAuth();
  const { colors, formatPrice } = usePreferences();
  const [alertPrice, setAlertPrice] = useState('');
  const [alert, setAlert] = useState<{ priceBelow: number | null; watchForRestock: boolean } | null>(null);
  const [pushDeviceCount, setPushDeviceCount] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!user) return;
    let active = true;
    Promise.all([getProductAlert(product.id), getPushRegistrationCount()])
      .then(([savedAlert, count]) => {
        if (!active) return;
        setAlert(savedAlert);
        setPushDeviceCount(count);
        setAlertPrice(
          savedAlert?.priceBelow === null || savedAlert?.priceBelow === undefined
            ? String((product.price * 0.9).toFixed(2))
            : String(savedAlert.priceBelow),
        );
      })
      .catch((loadError: unknown) => {
        if (active) setError(errorMessage(loadError, 'Could not load your product alert settings.'));
      });
    return () => {
      active = false;
    };
  }, [product.id, product.price, user]);

  if (!user) {
    return (
      <View style={[styles.card, { backgroundColor: colors.paleGreen }]}>
        <Text style={[styles.title, { color: colors.ink }]}>Price & restock alerts</Text>
        <Text style={[styles.body, { color: colors.muted }]}>
          Sign in and enable push notifications to hear when this product changes.
        </Text>
        <Link href="/account" style={[styles.link, { color: colors.green }]}>
          Sign in or create an account →
        </Link>
      </View>
    );
  }

  const persist = async (priceBelow: number | null, watchForRestock: boolean) => {
    if (!pushDeviceCount) {
      setError('Enable product notifications in Account before saving an alert.');
      return;
    }
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await saveProductAlert(product.id, priceBelow, watchForRestock);
      setAlert({ priceBelow, watchForRestock });
      setMessage('Your alert is saved. We’ll send a push notification when it matches.');
    } catch (saveError) {
      setError(errorMessage(saveError, 'Could not save this product alert.'));
    } finally {
      setBusy(false);
    }
  };

  const savePriceAlert = async () => {
    const target = Number(alertPrice);
    if (!Number.isFinite(target) || target < 0 || target >= product.price) {
      setError('Enter a target price below the current product price.');
      return;
    }
    await persist(target, alert?.watchForRestock ?? false);
  };

  const saveRestockAlert = async () => {
    await persist(alert?.priceBelow ?? null, true);
  };

  const removeAlert = async () => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await deleteProductAlert(product.id);
      setAlert(null);
      setAlertPrice(String((product.price * 0.9).toFixed(2)));
      setMessage('Your alert was removed.');
    } catch (removeError) {
      setError(errorMessage(removeError, 'Could not remove this product alert.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.card, { backgroundColor: colors.paleGreen }]}>
      <View style={styles.headerRow}>
        <Text style={[styles.title, { color: colors.ink }]}>Price & restock alerts</Text>
        <Link href="/alerts" style={[styles.manageLink, { color: colors.green }]}>Manage all</Link>
      </View>
      <Text style={[styles.body, { color: colors.muted }]}>
        {pushDeviceCount
          ? `Push notifications are enabled on ${pushDeviceCount} device${pushDeviceCount === 1 ? '' : 's'}.`
          : 'Enable push notifications in Account to receive product alerts.'}
      </Text>
      {!pushDeviceCount ? (
        <Link href="/account" style={[styles.link, { color: colors.green }]}>Manage notifications →</Link>
      ) : null}

      <View style={styles.presetRow}>
        {DISCOUNT_PRESETS.map((pct) => {
          const target = Number((product.price * (1 - pct / 100)).toFixed(2));
          const active = Number(alertPrice) === target;
          return (
            <Pressable
              key={pct}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => {
                setAlertPrice(String(target));
                setError('');
              }}
              style={[
                styles.presetChip,
                { borderColor: colors.line, backgroundColor: colors.white },
                active && { backgroundColor: colors.green, borderColor: colors.green },
              ]}
            >
              <Text
                style={[
                  styles.presetText,
                  { color: colors.ink },
                  active && { color: colors.isDark ? '#141714' : '#FFFFFF' },
                ]}
              >
                −{pct}% ({formatPrice(target)})
              </Text>
            </Pressable>
          );
        })}
      </View>

      <TextField
        label="Tell me when the price falls below (USD)"
        value={alertPrice}
        onChangeText={setAlertPrice}
        keyboardType="decimal-pad"
        accessibilityLabel="Price alert target"
      />
      {alert?.priceBelow !== null && alert?.priceBelow !== undefined ? (
        <Text style={[styles.status, { color: colors.green }]}>
          Price alert saved at {formatPrice(alert.priceBelow)} or less.
        </Text>
      ) : null}
      <ActionButton
        title={busy ? 'Please wait…' : 'Save price alert'}
        onPress={() => void savePriceAlert()}
        disabled={busy || !pushDeviceCount}
      />
      <View style={styles.gap} />
      <ActionButton
        title={busy ? 'Please wait…' : alert?.watchForRestock ? 'Restock alert is on' : 'Alert me when it’s available'}
        onPress={() => void saveRestockAlert()}
        disabled={busy || !pushDeviceCount || alert?.watchForRestock}
        secondary
      />
      {alert ? (
        <>
          <View style={styles.gap} />
          <ActionButton title="Remove product alerts" onPress={() => void removeAlert()} disabled={busy} secondary />
        </>
      ) : null}
      {error ? <Text accessibilityRole="alert" style={[styles.error, { color: colors.danger }]}>{error}</Text> : null}
      {message ? <Text style={[styles.status, { color: colors.green }]}>{message}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 14, padding: 15, marginBottom: 16 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 15, fontWeight: '700' },
  manageLink: { fontSize: 12.5, fontWeight: '700' },
  body: { fontSize: 13, lineHeight: 19, marginTop: 6, marginBottom: 10 },
  link: { fontSize: 13, fontWeight: '700', marginBottom: 12 },
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 },
  presetChip: { minHeight: 32, justifyContent: 'center', borderWidth: 1, borderRadius: 16, paddingHorizontal: 10 },
  presetText: { fontSize: 11.5, fontWeight: '700' },
  gap: { height: 8 },
  error: { fontSize: 13, lineHeight: 19, marginTop: 8 },
  status: { fontSize: 13, lineHeight: 19, marginTop: 8 },
});
