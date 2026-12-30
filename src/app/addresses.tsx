import { Link, router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  ActionButton,
  EmptyState,
  Heading,
  PageHeader,
  Screen,
  TextField,
  serifFont,
} from '../components/store-ui';
import { useToast } from '../components/toast';
import { useAuth } from '../auth/auth-context';
import { usePreferences } from '../store/preferences-context';
import { emptyAddress, type Address, type SavedAddress } from '../store/commerce';
import { deleteAddress, listSavedAddresses, saveAddress } from '../services/addresses-api';
import { errorMessage } from '../lib/error-message';

type AddressField = keyof Address;

const fields: { key: AddressField; label: string; keyboardType?: 'email-address' | 'phone-pad' }[] = [
  { key: 'fullName', label: 'Full name' },
  { key: 'email', label: 'Email address', keyboardType: 'email-address' },
  { key: 'phone', label: 'Phone number', keyboardType: 'phone-pad' },
  { key: 'street', label: 'Street address' },
  { key: 'city', label: 'City' },
  { key: 'region', label: 'State / region' },
  { key: 'postalCode', label: 'Postal code' },
];

export default function AddressesScreen() {
  const { user } = useAuth();
  const { colors } = usePreferences();
  const { showToast } = useToast();
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [loading, setLoading] = useState(Boolean(user));
  const [refreshing, setRefreshing] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [label, setLabel] = useState('Home');
  const [form, setForm] = useState<Address>({ ...emptyAddress, email: user?.email ?? '' });
  const [isDefault, setIsDefault] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const loadAddresses = useCallback(async () => {
    if (!user) return;
    try {
      const list = await listSavedAddresses();
      setAddresses(list);
      setError('');
    } catch (loadError) {
      setError(errorMessage(loadError, 'Could not load your saved addresses.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) return loadAddresses();
      return undefined;
    });
    return () => {
      cancelled = true;
    };
  }, [loadAddresses]);

  const openNew = () => {
    setEditingId(null);
    setLabel('Home');
    setForm({ ...emptyAddress, email: user?.email ?? '' });
    setIsDefault(addresses.length === 0);
    setError('');
    setFormOpen(true);
  };

  const openEdit = (item: SavedAddress) => {
    setEditingId(item.id);
    setLabel(item.label);
    setForm({
      fullName: item.fullName,
      email: item.email,
      phone: item.phone,
      street: item.street,
      city: item.city,
      region: item.region,
      postalCode: item.postalCode,
    });
    setIsDefault(item.isDefault);
    setError('');
    setFormOpen(true);
  };

  const handleSave = async () => {
    if (!user) return;
    if (fields.some((field) => !form[field.key].trim())) {
      setError('Please complete all address fields before saving.');
      return;
    }
    const effectiveEmail = (form.email.trim() || user.email || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(effectiveEmail)) {
      setError('Enter a valid email address.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await saveAddress(editingId, label, { ...form, email: effectiveEmail }, isDefault);
      setFormOpen(false);
      await loadAddresses();
      showToast(editingId ? 'Address updated.' : 'Address saved.');
    } catch (saveError) {
      setError(errorMessage(saveError, 'Could not save this address.'));
    } finally {
      setBusy(false);
    }
  };

  const handleSetDefault = async (item: SavedAddress) => {
    setBusy(true);
    setError('');
    try {
      await saveAddress(item.id, item.label, item, true);
      await loadAddresses();
      showToast(`${item.label} set as default.`);
    } catch (updateError) {
      setError(errorMessage(updateError, 'Could not update the default address.'));
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = (item: SavedAddress) => {
    Alert.alert(
      `Remove "${item.label}"?`,
      'This deletes the saved address from your account.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            setBusy(true);
            deleteAddress(item.id)
              .then(async () => {
                await loadAddresses();
                showToast('Address removed.');
              })
              .catch((deleteError: unknown) => {
                setError(errorMessage(deleteError, 'Could not delete this address.'));
              })
              .finally(() => setBusy(false));
          },
        },
      ],
    );
  };

  return (
    <Screen
      keyboardAware
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshing(true);
        void loadAddresses();
      }}
    >
      <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}>
        <Text style={[styles.backText, { color: colors.green }]}>←  Back</Text>
      </Pressable>
      <PageHeader subtitle="Manage your delivery destinations." />
      <Heading kicker="SAVED ADDRESSES" title="Your address book." />

      {!user ? (
        <EmptyState
          icon="⌂"
          title="Sign in to manage addresses."
          description="Saved addresses stay synced securely with your account."
          action={<Link href="/account" style={[styles.link, { color: colors.green }]}>Sign in →</Link>}
        />
      ) : (
        <>
          {error ? <Text accessibilityRole="alert" style={[styles.error, { color: colors.danger }]}>{error}</Text> : null}

          {!formOpen ? (
            <View style={styles.addWrap}>
              <ActionButton title="＋ Add a new address" onPress={openNew} disabled={busy} />
            </View>
          ) : (
            <View style={[styles.card, { backgroundColor: colors.white, borderColor: colors.line }]}>
              <Text style={[styles.sectionTitle, { color: colors.ink }]}>
                {editingId ? 'Edit address' : 'New address'}
              </Text>
              <TextField
                label="Label (e.g. Home, Studio)"
                value={label}
                onChangeText={setLabel}
                maxLength={40}
              />
              {fields.map((field) => (
                <TextField
                  key={field.key}
                  label={field.label}
                  value={form[field.key]}
                  onChangeText={(value) => setForm((current) => ({ ...current, [field.key]: value }))}
                  keyboardType={field.keyboardType ?? 'default'}
                  autoCapitalize={field.key === 'email' ? 'none' : 'words'}
                />
              ))}
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: isDefault }}
                onPress={() => setIsDefault((value) => !value)}
                style={styles.checkboxRow}
              >
                <Text style={[styles.checkboxText, { color: colors.ink }]}>
                  {isDefault ? '☑' : '☐'}  Use as my default delivery address
                </Text>
              </Pressable>
              <ActionButton
                title={busy ? 'Saving…' : 'Save address'}
                onPress={() => void handleSave()}
                disabled={busy}
              />
              <View style={styles.spacer} />
              <ActionButton
                title="Cancel"
                onPress={() => {
                  setFormOpen(false);
                  setError('');
                }}
                secondary
                disabled={busy}
              />
            </View>
          )}

          {loading ? (
            <Text style={[styles.help, { color: colors.muted }]}>Loading your addresses…</Text>
          ) : addresses.length === 0 && !formOpen ? (
            <EmptyState
              icon="⌂"
              title="No saved addresses yet."
              description="Add a delivery address to speed through checkout next time."
            />
          ) : (
            addresses.map((item) => (
              <View
                key={item.id}
                style={[styles.card, { backgroundColor: colors.white, borderColor: colors.line }]}
              >
                <View style={styles.cardHeader}>
                  <Text style={[styles.cardTitle, { color: colors.ink }]}>{item.label}</Text>
                  {item.isDefault ? (
                    <Text style={[styles.defaultBadge, { backgroundColor: colors.paleGreen, color: colors.green }]}>
                      Default
                    </Text>
                  ) : null}
                </View>
                <Text style={[styles.addressLine, { color: colors.ink }]}>{item.fullName}</Text>
                <Text style={[styles.addressLine, { color: colors.muted }]}>{item.street}</Text>
                <Text style={[styles.addressLine, { color: colors.muted }]}>
                  {item.city}, {item.region} {item.postalCode}
                </Text>
                <Text style={[styles.addressLine, { color: colors.muted }]}>
                  {item.phone} · {item.email}
                </Text>
                <View style={styles.actions}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => openEdit(item)}
                    disabled={busy}
                    style={styles.actionLink}
                  >
                    <Text style={[styles.actionLinkText, { color: colors.green }]}>Edit</Text>
                  </Pressable>
                  {!item.isDefault ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => void handleSetDefault(item)}
                      disabled={busy}
                      style={styles.actionLink}
                    >
                      <Text style={[styles.actionLinkText, { color: colors.green }]}>Set default</Text>
                    </Pressable>
                  ) : null}
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => confirmDelete(item)}
                    disabled={busy}
                    style={styles.actionLink}
                  >
                    <Text style={[styles.actionLinkText, { color: colors.danger }]}>Delete</Text>
                  </Pressable>
                </View>
              </View>
            ))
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
  addWrap: { marginBottom: 16 },
  card: { borderWidth: 1, borderRadius: 16, padding: 16, marginBottom: 12 },
  sectionTitle: { fontFamily: serifFont, fontSize: 20, marginBottom: 12 },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  cardTitle: { fontFamily: serifFont, fontSize: 18 },
  defaultBadge: { fontSize: 11, fontWeight: '700', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, overflow: 'hidden' },
  addressLine: { fontSize: 13.5, lineHeight: 20 },
  actions: { flexDirection: 'row', gap: 18, marginTop: 12, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#9994' },
  actionLink: { minHeight: 36, justifyContent: 'center' },
  actionLinkText: { fontSize: 13, fontWeight: '700' },
  checkboxRow: { minHeight: 42, justifyContent: 'center', marginBottom: 12 },
  checkboxText: { fontSize: 13.5, fontWeight: '600' },
  error: { fontSize: 13, lineHeight: 19, marginBottom: 12 },
  help: { fontSize: 13, marginTop: 12 },
  spacer: { height: 10 },
});
