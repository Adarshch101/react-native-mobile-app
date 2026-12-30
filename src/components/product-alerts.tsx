import { Link } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { Product } from '../data/products';
import { errorMessage } from '../lib/error-message';
import { useAuth } from '../auth/auth-context';
import { deleteProductAlert, getProductAlert, getPushRegistrationCount, saveProductAlert } from '../services/product-alerts-api';
import { ActionButton, TextField, theme } from './store-ui';

export function ProductAlertControls({ product }: { product: Product }) {
  const { user } = useAuth();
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
        setAlertPrice(savedAlert?.priceBelow === null || savedAlert?.priceBelow === undefined
          ? String(product.price)
          : String(savedAlert.priceBelow));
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
      <View style={styles.card}>
        <Text style={styles.title}>Price & restock alerts</Text>
        <Text style={styles.body}>Sign in and enable push notifications to hear when this product changes.</Text>
        <Link href="/account" style={styles.link}>Sign in or create an account →</Link>
      </View>
    );
  }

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

  const removeAlert = async () => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await deleteProductAlert(product.id);
      setAlert(null);
      setAlertPrice(String(product.price));
      setMessage('Your alert was removed.');
    } catch (removeError) {
      setError(errorMessage(removeError, 'Could not remove this product alert.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Price & restock alerts</Text>
      <Text style={styles.body}>
        {pushDeviceCount
          ? `Push notifications are enabled on ${pushDeviceCount} device${pushDeviceCount === 1 ? '' : 's'}.`
          : 'Enable push notifications in Account to receive product alerts.'}
      </Text>
      {!pushDeviceCount ? <Link href="/account" style={styles.link}>Manage notifications →</Link> : null}
      <TextField
        label="Tell me when the price falls below"
        value={alertPrice}
        onChangeText={setAlertPrice}
        keyboardType="decimal-pad"
        accessibilityLabel="Price alert target"
      />
      {alert?.priceBelow !== null && alert?.priceBelow !== undefined ? (
        <Text style={styles.status}>Price alert saved at ${alert.priceBelow.toFixed(2)} or less.</Text>
      ) : null}
      <ActionButton
        title={busy ? 'Please wait…' : 'Save price alert'}
        onPress={savePriceAlert}
        disabled={busy || !pushDeviceCount}
      />
      <View style={styles.gap} />
      <ActionButton
        title={busy ? 'Please wait…' : alert?.watchForRestock ? 'Restock alert is on' : 'Alert me when it’s available'}
        onPress={saveRestockAlert}
        disabled={busy || !pushDeviceCount || alert?.watchForRestock}
        secondary
      />
      {alert ? (
        <>
          <View style={styles.gap} />
          <ActionButton title="Remove product alerts" onPress={removeAlert} disabled={busy} secondary />
        </>
      ) : null}
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      {message ? <Text style={styles.status}>{message}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: theme.paleGreen, borderRadius: 14, padding: 15, marginBottom: 16 },
  title: { color: theme.ink, fontSize: 15, fontWeight: '700' },
  body: { color: theme.muted, fontSize: 13, lineHeight: 19, marginTop: 6, marginBottom: 10 },
  link: { color: theme.green, fontSize: 13, fontWeight: '700', marginBottom: 12 },
  gap: { height: 8 },
  error: { color: theme.danger, fontSize: 13, lineHeight: 19, marginTop: 8 },
  status: { color: theme.green, fontSize: 13, lineHeight: 19, marginTop: 8 },
});
