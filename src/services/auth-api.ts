import * as Linking from 'expo-linking';
import { requireSupabase } from '../lib/supabase';

export async function signUp(email: string, password: string, fullName: string) {
  const client = requireSupabase();
  const { data, error } = await client.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName },
      emailRedirectTo: Linking.createURL('auth/callback'),
    },
  });
  if (error) throw error;
  return data;
}

export async function signIn(email: string, password: string) {
  const { data, error } = await requireSupabase().auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}

export async function sendPasswordReset(email: string) {
  const { error } = await requireSupabase().auth.resetPasswordForEmail(email, {
    redirectTo: Linking.createURL('auth/callback', { queryParams: { type: 'recovery' } }),
  });
  if (error) throw error;
}

export async function updatePassword(newPassword: string) {
  const { error } = await requireSupabase().auth.updateUser({ password: newPassword });
  if (error) throw error;
}

export async function updateEmail(newEmail: string) {
  const { error } = await requireSupabase().auth.updateUser(
    { email: newEmail.trim() },
    { emailRedirectTo: Linking.createURL('auth/callback') },
  );
  if (error) throw error;
}

export async function deleteAccount() {
  const client = requireSupabase();
  const { error } = await client.functions.invoke('delete-account', { method: 'POST' });
  if (error) throw error;
  await client.auth.signOut();
}

export async function signInWithMagicLink(email: string) {
  const { error } = await requireSupabase().auth.signInWithOtp({
    email,
    options: {
      emailRedirectTo: Linking.createURL('auth/callback'),
    },
  });
  if (error) throw error;
}

export async function signInWithOAuth(provider: 'google' | 'apple') {
  const redirectTo = Linking.createURL('auth/callback');
  const { data, error } = await requireSupabase().auth.signInWithOAuth({
    provider,
    options: {
      redirectTo,
      skipBrowserRedirect: true,
    },
  });
  if (error) throw error;
  if (!data?.url) {
    throw new Error(`Could not start ${provider} sign-in. Check provider configuration in Supabase.`);
  }
  await Linking.openURL(data.url);
}

export async function signOut() {
  const { error } = await requireSupabase().auth.signOut();
  if (error) throw error;
}
