import { requireSupabase } from '../lib/supabase';

export type LoyaltySummary = {
  balance: number;
  referralCode: string;
  referralApplied: boolean;
  pointsPerDollar: number;
  pointsPerDollarOff: number;
  maxRedemptionPercent: number;
  referralBonusPoints: number;
  returnWindowDays: number;
};

export type LoyaltyTransaction = {
  id: string;
  transactionType:
    | 'order_earned'
    | 'referral_inviter'
    | 'referral_new_customer'
    | 'redemption'
    | 'redemption_refund';
  pointsDelta: number;
  createdAt: string;
};

export async function getLoyaltySummary(): Promise<LoyaltySummary> {
  const { data, error } = await requireSupabase().rpc('get_loyalty_summary');
  if (error) throw error;
  const row = data[0];
  if (!row) throw new Error('The loyalty balance is unavailable.');

  return {
    balance: Number(row.points_balance),
    referralCode: row.referral_code,
    referralApplied: row.referral_applied,
    pointsPerDollar: row.points_per_dollar,
    pointsPerDollarOff: row.points_per_dollar_off,
    maxRedemptionPercent: row.max_redemption_percent,
    referralBonusPoints: row.referral_bonus_points,
    returnWindowDays: row.return_window_days,
  };
}

export async function listLoyaltyTransactions(): Promise<LoyaltyTransaction[]> {
  const { data, error } = await requireSupabase()
    .from('loyalty_points_ledger')
    .select('id, transaction_type, points_delta, created_at')
    .order('created_at', { ascending: false })
    .limit(8);
  if (error) throw error;
  return data.map((transaction) => ({
    id: transaction.id,
    transactionType: transaction.transaction_type,
    pointsDelta: transaction.points_delta,
    createdAt: transaction.created_at,
  }));
}

export async function applyReferralCode(code: string): Promise<void> {
  const { error } = await requireSupabase().rpc('apply_referral_code', {
    p_referral_code: code.trim(),
  });
  if (error) throw error;
}
