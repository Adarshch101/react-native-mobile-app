import { requireSupabase } from '../lib/supabase';

export type ProductAlert = {
  priceBelow: number | null;
  watchForRestock: boolean;
};

export type SavedProductAlert = ProductAlert & {
  productId: string;
  createdAt: string;
};

export async function getProductAlert(productId: string): Promise<ProductAlert | null> {
  const { data, error } = await requireSupabase()
    .from('product_alerts')
    .select('price_below, watch_for_restock')
    .eq('product_id', productId)
    .maybeSingle();
  if (error) throw error;
  return data
    ? {
        priceBelow: data.price_below === null ? null : Number(data.price_below),
        watchForRestock: data.watch_for_restock,
      }
    : null;
}

export async function listAllProductAlerts(): Promise<SavedProductAlert[]> {
  const { data, error } = await requireSupabase()
    .from('product_alerts')
    .select('product_id, price_below, watch_for_restock, created_at')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data.map((row) => ({
    productId: row.product_id,
    priceBelow: row.price_below === null ? null : Number(row.price_below),
    watchForRestock: row.watch_for_restock,
    createdAt: row.created_at,
  }));
}

export async function saveProductAlert(
  productId: string,
  priceBelow: number | null,
  watchForRestock: boolean,
): Promise<void> {
  if (priceBelow === null && !watchForRestock) {
    throw new Error('Choose a price or restock alert before saving.');
  }
  if (priceBelow !== null && (!Number.isFinite(priceBelow) || priceBelow < 0)) {
    throw new Error('Enter a valid price for the alert.');
  }

  const { error } = await requireSupabase()
    .from('product_alerts')
    .upsert(
      { product_id: productId, price_below: priceBelow, watch_for_restock: watchForRestock },
      { onConflict: 'user_id,product_id' },
    );
  if (error) throw error;
}

export async function deleteProductAlert(productId: string): Promise<void> {
  const { error } = await requireSupabase()
    .from('product_alerts')
    .delete()
    .eq('product_id', productId);
  if (error) throw error;
}

export async function getPushRegistrationCount(): Promise<number> {
  const { count, error } = await requireSupabase()
    .from('push_tokens')
    .select('id', { count: 'exact', head: true });
  if (error) throw error;
  return count ?? 0;
}
