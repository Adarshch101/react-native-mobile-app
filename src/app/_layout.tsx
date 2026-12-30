import { Stack, router } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '../auth/auth-context';
import { StoreProvider, useStore } from '../store/store-context';
import { Notice, theme } from '../components/store-ui';
import { errorMessage } from '../lib/error-message';

function AppNavigation() {
  const insets = useSafeAreaInsets();
  const {
    hydrated,
    storageError,
    clearStorageError,
    retryShoppingSync,
    catalogError,
    clearCatalogError,
    refreshCatalog,
  } = useStore();
  const { sessionError, clearSessionError } = useAuth();
  const [notificationError, setNotificationError] = useState<string | null>(null);
  const hasNotice = Boolean(storageError || catalogError || sessionError || notificationError);

  useEffect(() => {
    if (!hydrated || Platform.OS === 'web') return;
    const openProduct = (response: Notifications.NotificationResponse | null) => {
      const data = response?.notification.request.content.data;
      const productId = data?.productId;
      if (typeof productId !== 'string' || !productId) return;
      router.push({ pathname: '/product/[id]', params: { id: productId } });
    };
    const listener = Notifications.addNotificationResponseReceivedListener(openProduct);
    Notifications.getLastNotificationResponseAsync()
      .then(async (response) => {
        openProduct(response);
        if (response) await Notifications.clearLastNotificationResponseAsync();
      })
      .catch((error: unknown) => {
        setNotificationError(errorMessage(error, 'Could not restore the last product notification.'));
      });
    return () => listener.remove();
  }, [hydrated]);

  if (!hydrated) {
    return (
      <View style={[styles.loading, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <StatusBar style="dark" />
        <ActivityIndicator size="large" color={theme.green} />
        <Text style={styles.loadingText}>Getting your good things ready…</Text>
      </View>
    );
  }

  return (
    <View style={styles.app}>
      <StatusBar style="dark" />
      {hasNotice ? (
        <View style={[styles.notices, { paddingTop: Math.max(insets.top, 8) }]}>
          {storageError ? (
            <Notice
              message={storageError}
              onDismiss={clearStorageError}
              actionTitle={storageError.startsWith('Shopping sync failed:') ? 'Retry sync' : undefined}
              onAction={storageError.startsWith('Shopping sync failed:') ? () => void retryShoppingSync() : undefined}
            />
          ) : null}
          {catalogError ? (
            <Notice
              message={catalogError}
              onDismiss={clearCatalogError}
              actionTitle="Retry"
              onAction={() => void refreshCatalog()}
            />
          ) : null}
          {sessionError ? (
            <Notice message={sessionError} onDismiss={clearSessionError} />
          ) : null}
          {notificationError ? (
            <Notice message={notificationError} onDismiss={() => setNotificationError(null)} />
          ) : null}
        </View>
      ) : null}
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.paper } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="product/[id]" options={{ presentation: 'card' }} />
        <Stack.Screen name="discover" options={{ presentation: 'card' }} />
        <Stack.Screen name="checkout" options={{ presentation: 'card' }} />
        <Stack.Screen name="orders/[id]" options={{ presentation: 'card' }} />
        <Stack.Screen name="admin" options={{ presentation: 'card' }} />
        <Stack.Screen name="compare" options={{ presentation: 'card' }} />
        <Stack.Screen name="auth/callback" options={{ presentation: 'card' }} />
      </Stack>
    </View>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StoreProvider>
          <AppNavigation />
        </StoreProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  app: { flex: 1, backgroundColor: theme.paper },
  notices: {
    paddingHorizontal: 16,
    backgroundColor: theme.paper,
    zIndex: 10,
  },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.paper,
  },
  loadingText: { color: theme.muted, fontSize: 14, marginTop: 12 },
});
