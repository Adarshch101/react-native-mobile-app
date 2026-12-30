import { Link, router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { EmptyState, Heading, PageHeader, Screen, formatDate, serifFont } from '../components/store-ui';
import { useToast } from '../components/toast';
import { useAuth } from '../auth/auth-context';
import { usePreferences } from '../store/preferences-context';
import { useStore } from '../store/store-context';
import { getProductsByIds } from '../services/products-api';
import { deleteProductAlert, listAllProductAlerts, type SavedProductAlert } from '../services/product-alerts-api';
import { errorMessage } from '../lib/error-message';

export default function AlertsScreen() {
  const { user } = useAuth();
  const { colors, formatPrice } = usePreferences();
  const { products, mergeProducts } = useStore();
  const { showToast } = useToast();
  const [alerts, setAlerts] = useState<SavedProductAlert[]>([]);
  const [loading, setLoading] = useState(Boolean(user));
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadAlerts = useCallback(async () => {
    if (!user) {
      setRefreshing(false);
      return;
    }
    try {
      const rows = await listAllProductAlerts();
      setAlerts(rows);
      setError('');
      const ids = rows.map((row) => row.productId);
      if (ids.length) {
        const fetched = await getProductsByIds(ids);
        mergeProducts(fetched);
      }
    } catch (loadError) {
      setError(errorMessage(loadError, 'Could not load your alerts.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [mergeProducts, user]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) return loadAlerts();
      return undefined;
    });
    return () => {
      cancelled = true;
    };
  }, [loadAlerts, user]);

  const confirmRemove = (productId: string, name: string) => {
    Alert.alert('Remove alert?', `Stop notifications for ${name}.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          deleteProductAlert(productId)
            .then(() => {
              setAlerts((current) => current.filter((item) => item.productId !== productId));
              showToast('Alert removed.');
            })
            .catch((removeError: unknown) => {
              setError(errorMessage(removeError, 'Could not remove alert.'));
            });
        },
      },
    ]);
  };

  return (
    <Screen
      refreshing={refreshing}
      onRefresh={() => {
        if (!user) return;
        setRefreshing(true);
        void loadAlerts();
      }}
    >
      <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}>
        <Text style={[styles.backText, { color: colors.green }]}>←  Back</Text>
      </Pressable>
      <PageHeader subtitle="Your price drops & restock watches." />
      <Heading kicker="WATCHLIST ALERTS" title="Product alerts." />

      {!user ? (
        <EmptyState
          icon="◌"
          title="Sign in to view your alerts."
          description="Price drop and restock alerts are synced to your account."
          action={<Link href="/account" style={[styles.link, { color: colors.green }]}>Sign in →</Link>}
        />
      ) : (
        <>
          {error ? <Text accessibilityRole="alert" style={[styles.error, { color: colors.danger }]}>{error}</Text> : null}
          {loading ? (
            <Text style={[styles.note, { color: colors.muted }]}>Loading your alerts…</Text>
          ) : alerts.length === 0 ? (
            <EmptyState
              icon="◌"
              title="No active alerts."
              description="Open any product page to set a price-drop or restock alert."
              action={<Link href="/shop" style={[styles.link, { color: colors.green }]}>Explore the collection →</Link>}
            />
          ) : (
            alerts.map((item) => {
              const product = products.find((p) => p.id === item.productId);
              const name = product?.name ?? item.productId;
              return (
                <View
                  key={item.productId}
                  style={[styles.card, { backgroundColor: colors.white, borderColor: colors.line }]}
                >
                  <Text style={[styles.title, { color: colors.ink }]}>{name}</Text>
                  <Text style={[styles.meta, { color: colors.muted }]}>Added {formatDate(item.createdAt)}</Text>
                  <View style={styles.badges}>
                    {item.priceBelow !== null ? (
                      <Text style={[styles.badge, { backgroundColor: colors.paleGreen, color: colors.green }]}>
                        Below {formatPrice(item.priceBelow)}
                      </Text>
                    ) : null}
                    {item.watchForRestock ? (
                      <Text style={[styles.badge, { backgroundColor: colors.paleGreen, color: colors.green }]}>
                        Restock watch
                      </Text>
                    ) : null}
                  </View>
                  <View style={[styles.actions, { borderTopColor: colors.line }]}>
                    <Link
                      href={{ pathname: '/product/[id]', params: { id: item.productId } }}
                      style={[styles.actionText, { color: colors.green }]}
                    >
                      View product →
                    </Link>
                    <Pressable accessibilityRole="button" onPress={() => confirmRemove(item.productId, name)}>
                      <Text style={[styles.actionText, { color: colors.danger }]}>Remove</Text>
                    </Pressable>
                  </View>
                </View>
              );
            })
          )}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  back: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', marginBottom: 4 },
  backText: { fontSize: 14, fontWeight: '700' },
  link: { fontSize: 14, fontWeight: '700', paddingVertical: 8 },
  error: { fontSize: 13, lineHeight: 19, marginBottom: 12 },
  note: { fontSize: 13, marginTop: 12 },
  card: { borderWidth: 1, borderRadius: 16, padding: 16, marginBottom: 12 },
  title: { fontFamily: serifFont, fontSize: 18 },
  meta: { fontSize: 12, marginTop: 3 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  badge: { fontSize: 12, fontWeight: '700', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, overflow: 'hidden' },
  actions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: 12,
    paddingTop: 10,
  },
  actionText: { fontSize: 13, fontWeight: '700', paddingVertical: 4 },
});
