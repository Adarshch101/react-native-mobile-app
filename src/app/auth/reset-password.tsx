import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ActionButton, Heading, Screen, TextField, serifFont } from '../../components/store-ui';
import { useToast } from '../../components/toast';
import { usePreferences } from '../../store/preferences-context';
import { updatePassword } from '../../services/auth-api';
import { errorMessage } from '../../lib/error-message';

export default function ResetPasswordScreen() {
  const { colors } = usePreferences();
  const { showToast } = useToast();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleReset = async () => {
    if (password.length < 8) {
      setError('Choose a password with at least 8 characters.');
      return;
    }
    if (password !== confirm) {
      setError('The passwords do not match.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await updatePassword(password);
      showToast('Your password has been updated.');
      router.replace('/account');
    } catch (resetError) {
      setError(errorMessage(resetError, 'Could not update your password.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen keyboardAware contentStyle={styles.content}>
      <Heading
        kicker="ACCOUNT RECOVERY"
        title="Set a new password."
        description="Choose a fresh password for your Goodkind account."
      />
      <View style={[styles.card, { backgroundColor: colors.white, borderColor: colors.line }]}>
        <Text style={[styles.title, { color: colors.ink }]}>New password</Text>
        <TextField
          label="New password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoCapitalize="none"
          autoComplete="new-password"
        />
        <TextField
          label="Confirm new password"
          value={confirm}
          onChangeText={setConfirm}
          secureTextEntry
          autoCapitalize="none"
          autoComplete="new-password"
        />
        {error ? <Text accessibilityRole="alert" style={[styles.error, { color: colors.danger }]}>{error}</Text> : null}
        <ActionButton
          title={busy ? 'Updating…' : 'Update password'}
          onPress={() => void handleReset()}
          disabled={busy}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { justifyContent: 'center' },
  card: { borderWidth: 1, borderRadius: 16, padding: 18 },
  title: { fontFamily: serifFont, fontSize: 20, marginBottom: 14 },
  error: { fontSize: 13, lineHeight: 19, marginBottom: 12 },
});
