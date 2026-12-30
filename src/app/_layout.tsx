import { Stack, router, type ErrorBoundaryProps } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '../auth/auth-context';
import { PreferencesProvider, usePreferences } from '../store/preferences-context';
import { StoreProvider, useStore } from '../store/store-context';
import { Notice, serifFont, theme } from '../components/store-ui';
import { ToastProvider } from '../components/toast';
import { OfflineBanner } from '../components/offline-banner';
import { SidebarProvider } from '../components/sidebar-drawer';
import { errorMessage } from '../lib/error-message';

export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return (
    <SafeAreaProvider>
      <View style={styles.errorScreen}>
        <StatusBar style="dark" />
        <Text style={styles.errorGlyph}>✳</Text>
        <Text style={styles.errorTitle}>Something went sideways.</Text>
        <Text style={styles.errorBody}>
          {error?.message || 'An unexpected error interrupted this screen.'}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => void retry()}
          style={styles.errorButton}
        >
          <Text style={styles.errorButtonText}>Try again</Text>
        </Pressable>
      </View>
    </SafeAreaProvider>
  );
}

function AppNavigation() {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = usePreferences();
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
      <View
        style={[
          styles.loading,
          { backgroundColor: colors.paper, paddingTop: insets.top, paddingBottom: insets.bottom },
        ]}
      >
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <ActivityIndicator size="large" color={colors.green} />
        <Text style={[styles.loadingText, { color: colors.muted }]}>Getting your good things ready…</Text>
      </View>
    );
  }

  return (
    <View style={[styles.app, { backgroundColor: colors.paper }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <View style={[styles.notices, { backgroundColor: colors.paper, paddingTop: hasNotice ? Math.max(insets.top, 8) : 0 }]}>
        <OfflineBanner hasError={Boolean(catalogError)} />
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
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.paper } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="product/[id]" options={{ presentation: 'card' }} />
        <Stack.Screen name="discover" options={{ presentation: 'card' }} />
        <Stack.Screen name="checkout" options={{ presentation: 'card' }} />
        <Stack.Screen name="orders/[id]" options={{ presentation: 'card' }} />
        <Stack.Screen name="addresses" options={{ presentation: 'card' }} />
        <Stack.Screen name="alerts" options={{ presentation: 'card' }} />
        <Stack.Screen name="notifications" options={{ presentation: 'card' }} />
        <Stack.Screen name="admin" options={{ presentation: 'card' }} />
        <Stack.Screen name="compare" options={{ presentation: 'card' }} />
        <Stack.Screen name="auth/callback" options={{ presentation: 'card' }} />
        <Stack.Screen name="auth/reset-password" options={{ presentation: 'card' }} />
      </Stack>
    </View>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <PreferencesProvider>
        <AuthProvider>
          <StoreProvider>
            <ToastProvider>
              <SidebarProvider>
                <AppNavigation />
              </SidebarProvider>
            </ToastProvider>
          </StoreProvider>
        </AuthProvider>
      </PreferencesProvider>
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
  errorScreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    backgroundColor: theme.paper,
  },
  errorGlyph: { color: theme.green, fontSize: 38, marginBottom: 12 },
  errorTitle: { color: theme.ink, fontFamily: serifFont, fontSize: 24, textAlign: 'center' },
  errorBody: { color: theme.muted, fontSize: 14, lineHeight: 20, textAlign: 'center', marginTop: 8, marginBottom: 20 },
  errorButton: {
    minHeight: 48,
    paddingHorizontal: 24,
    borderRadius: 12,
    backgroundColor: theme.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorButtonText: { color: theme.white, fontSize: 14, fontWeight: '700' },
});
