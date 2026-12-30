import type { Address } from '../store/commerce';
import { requireSupabase } from '../lib/supabase';

function addressFromProfile(
  profile: {
    full_name: string | null;
    phone: string | null;
    street: string | null;
    city: string | null;
    region: string | null;
    postal_code: string | null;
  },
  email: string,
): Address {
  return {
    fullName: profile.full_name ?? '',
    email,
    phone: profile.phone ?? '',
    street: profile.street ?? '',
    city: profile.city ?? '',
    region: profile.region ?? '',
    postalCode: profile.postal_code ?? '',
  };
}

export async function getProfile(): Promise<Address> {
  const client = requireSupabase();
  const { data: authData, error: authError } = await client.auth.getUser();
  if (authError) throw authError;
  if (!authData.user) throw new Error('Sign in to view your profile.');

  const { data, error } = await client
    .from('profiles')
    .select('full_name, phone, street, city, region, postal_code')
    .eq('id', authData.user.id)
    .single();
  if (error) throw error;
  return addressFromProfile(data, authData.user.email ?? '');
}

export async function updateProfile(address: Address): Promise<Address> {
  const client = requireSupabase();
  const { data: authData, error: authError } = await client.auth.getUser();
  if (authError) throw authError;
  if (!authData.user) throw new Error('Sign in to update your profile.');

  const { data, error } = await client
    .from('profiles')
    .upsert(
      {
        id: authData.user.id,
        full_name: address.fullName.trim(),
        phone: address.phone.trim(),
        street: address.street.trim(),
        city: address.city.trim(),
        region: address.region.trim(),
        postal_code: address.postalCode.trim(),
      },
      { onConflict: 'id' },
    )
    .select('full_name, phone, street, city, region, postal_code')
    .single();
  if (error) throw error;
  return addressFromProfile(data, authData.user.email ?? address.email);
}
