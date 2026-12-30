import { memo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ActionButton, TextField, serifFont } from './store-ui';
import { useToast } from './toast';
import { usePreferences } from '../store/preferences-context';
import { errorMessage } from '../lib/error-message';
import { updateEmail, updatePassword } from '../services/auth-api';

export const ChangeEmailCard = memo(function ChangeEmailCard({ currentEmail }: { currentEmail: string }) {
  const { colors } = usePreferences();
  const { showToast } = useToast();
  const [newEmail, setNewEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async () => {
    setMessage('');
    setError('');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail.trim())) {
      setError('Enter a valid email address.');
      return;
    }
    setBusy(true);
    try {
      await updateEmail(newEmail);
      setNewEmail('');
      setMessage('Confirmation sent. Verify both emails to finish changing your address.');
      showToast('Email confirmation sent.');
    } catch (err) {
      setError(errorMessage(err, 'Could not start email change.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.card, { backgroundColor: colors.white, borderColor: colors.line }]}>
      <Text style={[styles.sectionTitle, { color: colors.ink }]}>Change email</Text>
      <TextField
        label="New email address"
        value={newEmail}
        onChangeText={setNewEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        placeholder={currentEmail || 'you@example.com'}
      />
      {error ? <Text accessibilityRole="alert" style={[styles.error, { color: colors.danger }]}>{error}</Text> : null}
      {message ? <Text style={[styles.success, { color: colors.green }]}>{message}</Text> : null}
      <ActionButton
        title={busy ? 'Sending…' : 'Send confirmation email'}
        onPress={() => void handleSubmit()}
        disabled={busy}
        secondary
      />
    </View>
  );
});

export const ChangePasswordCard = memo(function ChangePasswordCard() {
  const { colors } = usePreferences();
  const { showToast } = useToast();
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async () => {
    setMessage('');
    setError('');
    if (newPassword.length < 8) {
      setError('Choose a password with at least 8 characters.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError('The passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      await updatePassword(newPassword);
      setNewPassword('');
      setConfirmNewPassword('');
      setMessage('Your password was updated.');
      showToast('Password updated.');
    } catch (err) {
      setError(errorMessage(err, 'Could not update your password.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.card, { backgroundColor: colors.white, borderColor: colors.line }]}>
      <Text style={[styles.sectionTitle, { color: colors.ink }]}>Change password</Text>
      <TextField
        label="New password"
        value={newPassword}
        onChangeText={setNewPassword}
        secureTextEntry
        autoCapitalize="none"
        autoComplete="new-password"
      />
      <TextField
        label="Confirm new password"
        value={confirmNewPassword}
        onChangeText={setConfirmNewPassword}
        secureTextEntry
        autoCapitalize="none"
        autoComplete="new-password"
      />
      {error ? <Text accessibilityRole="alert" style={[styles.error, { color: colors.danger }]}>{error}</Text> : null}
      {message ? <Text style={[styles.success, { color: colors.green }]}>{message}</Text> : null}
      <ActionButton
        title={busy ? 'Updating…' : 'Update password'}
        onPress={() => void handleSubmit()}
        disabled={busy}
        secondary
      />
    </View>
  );
});

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 16, padding: 16, marginBottom: 14 },
  sectionTitle: { fontFamily: serifFont, fontSize: 19, marginBottom: 12 },
  success: { fontSize: 13, lineHeight: 19, marginTop: 6, marginBottom: 10 },
  error: { fontSize: 13, lineHeight: 19, marginBottom: 10 },
});
