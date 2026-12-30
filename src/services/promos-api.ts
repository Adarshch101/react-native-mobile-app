import { requireSupabase } from '../lib/supabase';

export type AppliedPromo = {
  code: string;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  discountAmount: number;
};

export async function validatePromoCode(code: string, subtotal: number): Promise<AppliedPromo> {
  const cleaned = code.trim().toUpperCase();
  if (!cleaned) throw new Error('Enter a promo code first.');
  const { data, error } = await requireSupabase().rpc('validate_promo_code', {
    p_code: cleaned,
    p_subtotal: subtotal,
  });
  if (error) throw error;
  const row = data?.[0];
  if (!row) throw new Error('That promo code is invalid or expired.');
  return {
    code: row.code,
    discountType: row.discount_type === 'fixed' ? 'fixed' : 'percent',
    discountValue: Number(row.discount_value),
    discountAmount: Number(row.discount_amount),
  };
}
