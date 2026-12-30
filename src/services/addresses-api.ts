import { requireSupabase } from '../lib/supabase';
import type { Address, SavedAddress } from '../store/commerce';

function fromRow(row: {
  id: string;
  label: string;
  full_name: string;
  email: string;
  phone: string;
  street: string;
  city: string;
  region: string;
  postal_code: string;
  is_default: boolean;
}): SavedAddress {
  return {
    id: row.id,
    label: row.label,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    street: row.street,
    city: row.city,
    region: row.region,
    postalCode: row.postal_code,
    isDefault: row.is_default,
  };
}

const addressColumns = 'id, label, full_name, email, phone, street, city, region, postal_code, is_default';

export async function listSavedAddresses(): Promise<SavedAddress[]> {
  const { data, error } = await requireSupabase()
    .from('user_addresses')
    .select(addressColumns)
    .order('is_default', { ascending: false })
    .order('created_at', { ascending: true });
  if (error) throw error;
  return data.map(fromRow);
}

export async function saveAddress(
  id: string | null,
  label: string,
  address: Address,
  isDefault: boolean,
): Promise<string> {
  const { data, error } = await requireSupabase().rpc('save_user_address', {
    p_address_id: id,
    p_label: label.trim() || 'Home',
    p_address: {
      fullName: address.fullName.trim(),
      email: address.email.trim(),
      phone: address.phone.trim(),
      street: address.street.trim(),
      city: address.city.trim(),
      region: address.region.trim(),
      postalCode: address.postalCode.trim(),
    },
    p_is_default: isDefault,
  });
  if (error) throw error;
  return data;
}

export async function deleteAddress(id: string): Promise<void> {
  const { error } = await requireSupabase().rpc('delete_user_address', {
    p_address_id: id,
  });
  if (error) throw error;
}

export type DeliveryRange = { minimum: number; maximum: number } | null;

export async function getDeliveryRange(): Promise<DeliveryRange> {
  const { data, error } = await requireSupabase()
    .from('store_settings')
    .select('min_delivery_business_days, max_delivery_business_days')
    .eq('singleton', true)
    .single();
  if (error) throw error;
  if (data.min_delivery_business_days === null || data.max_delivery_business_days === null) {
    return null;
  }
  return {
    minimum: data.min_delivery_business_days,
    maximum: data.max_delivery_business_days,
  };
}

export async function updateDeliveryRange(minimum: number | null, maximum: number | null): Promise<void> {
  const { error } = await requireSupabase()
    .from('store_settings')
    .update({
      min_delivery_business_days: minimum,
      max_delivery_business_days: maximum,
      updated_at: new Date().toISOString(),
    })
    .eq('singleton', true);
  if (error) throw error;
}
