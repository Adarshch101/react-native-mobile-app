import { Link, router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { EmptyState, Heading, PageHeader, Screen, formatDate, serifFont } from '../components/store-ui';
import { useToast } from '../components/toast';
import { useAuth } from '../auth/auth-context';
import { usePreferences } from '../store/preferences-context';
import {
  deleteNotification,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type AppNotification,
} from '../services/notifications-api';
import { errorMessage } from '../lib/error-message';

export default function NotificationsScreen() {
  const { user } = useAuth();
  const { colors } = usePreferences();
  const { showToast } = useToast();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(Boolean(user));
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!user) {
      setRefreshing(false);
      return;
    }
    try {
      const list = await listNotifications();
      setItems(list);
      setError('');
    } catch (loadError) {
      setError(errorMessage(loadError, 'Could not load notifications right now.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) return load();
      return undefined;
    });
    return () => {
      cancelled = true;
    };
  }, [load, user]);

  const unreadCount = items.filter((item) => !item.readAt).length;

  const handleOpen = async (item: AppNotification) => {
    if (!item.readAt) {
      setItems((current) =>
        current.map((entry) =>
          entry.id === item.id ? { ...entry, readAt: new Date().toISOString() } : entry,
        ),
      );
      void markNotificationRead(item.id).catch(() => {});
    }
    if (item.relatedPath?.startsWith('/orders/')) {
      const orderId = item.relatedPath.slice('/orders/'.length);
      router.push({ pathname: '/orders/[id]', params: { id: orderId } });
    } else if (item.relatedPath?.startsWith('/product/')) {
      const productId = item.relatedPath.slice('/product/'.length);
      router.push({ pathname: '/product/[id]', params: { id: productId } });
    }
  };

  const handleMarkAll = async () => {
    try {
      await markAllNotificationsRead();
      const now = new Date().toISOString();
      setItems((current) => current.map((item) => ({ ...item, readAt: item.readAt ?? now })));
      showToast('All caught up.');
    } catch (err) {
      setError(errorMessage(err, 'Could not mark notifications as read.'));
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteNotification(id);
      setItems((current) => current.filter((item) => item.id !== id));
    } catch (err) {
      setError(errorMessage(err, 'Could not delete notification.'));
    }
  };

  return (
    <Screen
      refreshing={refreshing}
      onRefresh={() => {
        if (!user) return;
        setRefreshing(true);
        void load();
      }}
    >
      <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}>
        <Text style={[styles.backText, { color: colors.green }]}>←  Back</Text>
      </Pressable>
      <PageHeader subtitle="Order updates, rewards & alerts." />
      <View style={styles.headingRow}>
        <Heading kicker="INBOX" title="Notifications." style={styles.headingCopy} />
        {unreadCount > 0 ? (
          <Pressable accessibilityRole="button" onPress={() => void handleMarkAll()} style={styles.markAllBtn}>
            <Text style={[styles.markAllText, { color: colors.green }]}>Mark all read</Text>
          </Pressable>
        ) : null}
      </View>

      {!user ? (
        <EmptyState
          icon="◌"
          title="Sign in to see your updates."
          description="Order updates, reward milestones, and price drops appear here."
          action={<Link href="/account" style={[styles.link, { color: colors.green }]}>Sign in →</Link>}
        />
      ) : (
        <>
          {error ? <Text accessibilityRole="alert" style={[styles.error, { color: colors.danger }]}>{error}</Text> : null}
          {loading ? (
            <Text style={[styles.note, { color: colors.muted }]}>Loading notifications…</Text>
          ) : items.length === 0 ? (
            <EmptyState
              icon="◌"
              title="All quiet here."
              description="Updates about your orders and saved items will show up in this inbox."
            />
          ) : (
            items.map((item) => {
              const unread = !item.readAt;
              return (
                <View
                  key={item.id}
                  style={[
                    styles.card,
                    { backgroundColor: unread ? colors.paleGreen : colors.white, borderColor: colors.line },
                  ]}
                >
                  <Pressable accessibilityRole="button" onPress={() => void handleOpen(item)}>
                    <View style={styles.titleRow}>
                      <Text style={[styles.title, { color: colors.ink }]}>{item.title}</Text>
                      {unread ? <View style={[styles.dot, { backgroundColor: colors.orange }]} /> : null}
                    </View>
                    <Text style={[styles.body, { color: colors.muted }]}>{item.body}</Text>
                    <Text style={[styles.date, { color: colors.muted }]}>{formatDate(item.createdAt)}</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => void handleDelete(item.id)}
                    style={styles.removeBtn}
                  >
                    <Text style={[styles.removeText, { color: colors.danger }]}>Dismiss</Text>
                  </Pressable>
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
  headingRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  headingCopy: { flex: 1 },
  markAllBtn: { minHeight: 40, justifyContent: 'center', paddingTop: 14 },
  markAllText: { fontSize: 13, fontWeight: '700' },
  link: { fontSize: 14, fontWeight: '700', paddingVertical: 8 },
  error: { fontSize: 13, lineHeight: 19, marginBottom: 12 },
  note: { fontSize: 13, marginTop: 12 },
  card: { borderWidth: 1, borderRadius: 15, padding: 15, marginBottom: 10 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  title: { fontFamily: serifFont, fontSize: 17, flex: 1 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  body: { fontSize: 13.5, lineHeight: 19, marginTop: 5 },
  date: { fontSize: 11.5, marginTop: 8 },
  removeBtn: { alignSelf: 'flex-end', minHeight: 30, justifyContent: 'center', marginTop: 4 },
  removeText: { fontSize: 12, fontWeight: '700' },
});
