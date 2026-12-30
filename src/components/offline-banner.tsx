import { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { usePreferences } from '../store/preferences-context';

export function useIsOnline() {
  const [online, setOnline] = useState(() =>
    Platform.OS === 'web' && typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  return online;
}

export function OfflineBanner({ hasError }: { hasError?: boolean }) {
  const online = useIsOnline();
  const { colors } = usePreferences();
  if (online && !hasError) return null;

  return (
    <View
      accessibilityRole="alert"
      style={[
        styles.banner,
        { backgroundColor: colors.dangerBg, borderColor: colors.dangerBorder },
      ]}
    >
      <Text style={[styles.text, { color: colors.danger }]}>
        {online
          ? 'Having trouble reaching the store. Showing saved items when available.'
          : 'You’re offline. Browsing your saved catalog until you reconnect.'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 8,
  },
  text: { fontSize: 12, fontWeight: '600', textAlign: 'center', lineHeight: 16 },
});
