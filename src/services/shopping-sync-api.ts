import type { Json } from '../lib/database.types';
import { requireSupabase } from '../lib/supabase';
import { cartLineKey, parseCartLineKey, type Cart } from '../store/commerce';

export type ShoppingSnapshot = { cart: Cart; wishlist: string[] };

function cartPayload(cart: Cart): Json {
  return Object.entries(cart).map(([key, quantity]): Json => {
    const line = parseCartLineKey(key);
    return {
      product_id: line.productId,
      ...(line.color ? { color: line.color } : {}),
      quantity,
    };
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function parseSnapshot(value: unknown): ShoppingSnapshot {
  if (!isRecord(value)) {
    throw new Error('The saved shopping data has an invalid format.');
  }
  const snapshot = value;
  if (!Array.isArray(snapshot.cart) || !Array.isArray(snapshot.wishlist)) {
    throw new Error('The saved shopping data is incomplete.');
  }

  const cart: Cart = {};
  for (const entry of snapshot.cart) {
    if (!isRecord(entry)) {
      throw new Error('A saved cart item has an invalid format.');
    }
    if (typeof entry.product_id !== 'string' || typeof entry.color !== 'string' ||
      typeof entry.quantity !== 'number' || !Number.isInteger(entry.quantity) ||
      entry.quantity < 1 || entry.quantity > 50) {
      throw new Error('A saved cart item is incomplete.');
    }
    cart[cartLineKey(entry.product_id, entry.color)] = entry.quantity;
  }

  const wishlist: string[] = [];
  for (const productId of snapshot.wishlist) {
    if (typeof productId !== 'string') throw new Error('The saved wishlist has an invalid format.');
    wishlist.push(productId);
  }
  return { cart, wishlist };
}

export async function getAccountShoppingData(): Promise<ShoppingSnapshot> {
  const client = requireSupabase();
  const [{ data: cartRows, error: cartError }, { data: wishlistRows, error: wishlistError }] =
    await Promise.all([
      client.from('user_cart_items').select('product_id, color, quantity'),
      client.from('user_wishlist').select('product_id'),
    ]);
  if (cartError) throw cartError;
  if (wishlistError) throw wishlistError;
  return parseSnapshot({
    cart: cartRows.map((row) => ({
      product_id: row.product_id,
      color: row.color,
      quantity: row.quantity,
    })),
    wishlist: wishlistRows.map((row) => row.product_id),
  });
}

export async function mergeGuestShoppingData(
  cart: Cart,
  wishlist: string[],
): Promise<ShoppingSnapshot> {
  const { data, error } = await requireSupabase().rpc('merge_shopping_data', {
    p_cart: cartPayload(cart),
    p_wishlist: wishlist,
  });
  if (error) throw error;
  return parseSnapshot(data);
}

export async function saveAccountShoppingData(
  cart: Cart,
  wishlist: string[],
): Promise<void> {
  const { error } = await requireSupabase().rpc('save_shopping_data', {
    p_cart: cartPayload(cart),
    p_wishlist: wishlist,
  });
  if (error) throw error;
}
