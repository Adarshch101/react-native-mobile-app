import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ActionButton, Screen, serifFont } from '../../components/store-ui';
import { errorMessage } from '../../lib/error-message';
import { supabase } from '../../lib/supabase';
import { usePreferences } from '../../store/preferences-context';

export default function AuthCallbackScreen() {
  const { colors } = usePreferences();
  const [error, setError] = useState('');
  const [processing, setProcessing] = useState(true);

  useEffect(() => {
    let active = true;
    let handled = false;

    const finishAuth = async (url: string) => {
      if (handled) return;
      handled = true;

      try {
        if (!supabase) {
          throw new Error('Supabase is not configured. Add your project URL and anon key to .env.');
        }
        const parsedUrl = new URL(url);
        const parameters = new URLSearchParams(parsedUrl.search);
        for (const [key, value] of new URLSearchParams(parsedUrl.hash.slice(1))) {
          parameters.set(key, value);
        }

        const providerError = parameters.get('error_description');
        if (providerError) throw new Error(providerError.replace(/\+/g, ' '));

        const code = parameters.get('code');
        let sessionError: Error | null = null;
        if (code) {
          ({ error: sessionError } = await supabase.auth.exchangeCodeForSession(code));
        } else {
          const accessToken = parameters.get('access_token');
          const refreshToken = parameters.get('refresh_token');
          if (!accessToken || !refreshToken) {
            throw new Error('The sign-in link is incomplete or has expired. Request a new confirmation email.');
          }
          ({ error: sessionError } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          }));
        }
        if (sessionError) throw sessionError;

        const authType = parameters.get('type');
        if (active) {
          router.replace(authType === 'recovery' ? '/auth/reset-password' : '/account');
        }
      } catch (callbackError) {
        if (active) {
          setError(errorMessage(callbackError, 'Could not verify the sign-in link.'));
          setProcessing(false);
        }
      }
    };

    const subscription = Linking.addEventListener('url', ({ url }) => {
      void finishAuth(url);
    });
    const isAuthCallbackUrl = (url: string) =>
      /[?#&](code|access_token|refresh_token|error_description)=/i.test(url);

    Linking.getInitialURL()
      .then((url) => {
        if (url && isAuthCallbackUrl(url)) return finishAuth(url);
        if (active && !handled) {
          setError('No sign-in token was found. Open the latest confirmation link from your email.');
          setProcessing(false);
        }
      })
      .catch((initialUrlError: unknown) => {
        if (active) {
          setError(errorMessage(initialUrlError, 'Could not read the sign-in link.'));
          setProcessing(false);
        }
      });

    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  return (
    <Screen contentStyle={styles.content}>
      <View style={[styles.card, { backgroundColor: colors.white, borderColor: colors.line }]}>
        <Text style={[styles.title, { color: colors.ink }]}>{processing ? 'Verifying your email…' : 'Email verification'}</Text>
        {error ? <Text accessibilityRole="alert" style={[styles.error, { color: colors.danger }]}>{error}</Text> : null}
        {!processing ? (
          <ActionButton title="Back to account" onPress={() => router.replace('/account')} />
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { justifyContent: 'center' },
  card: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 20,
  },
  title: { fontFamily: serifFont, fontSize: 23, marginBottom: 12 },
  error: { fontSize: 13, lineHeight: 19, marginBottom: 14 },
});
