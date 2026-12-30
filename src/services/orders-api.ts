import type { Json } from '../lib/database.types';
import { requireSupabase } from '../lib/supabase';
import type { Address, Order, OrderRequest } from '../store/commerce';
import { parseCartLineKey } from '../store/commerce';
import { clearProductCaches, invalidateProductCache } from './products-api';

function addressFromJson(value: Json): Address {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('The saved order has an invalid delivery address.');
  }

  const fields = value as Record<string, Json | undefined>;
  const read = (field: string) => {
    const entry = fields[field];
    if (typeof entry !== 'string') throw new Error('The saved order address is incomplete.');
    return entry;
  };

  return {
    fullName: read('fullName'),
    email: read('email'),
    phone: read('phone'),
    street: read('street'),
    city: read('city'),
    region: read('region'),
    postalCode: read('postalCode'),
  };
}

function displayStatus(status: string): Order['status'] {
  switch (status) {
    case 'confirmed':
      return 'Confirmed';
    case 'processing':
      return 'Preparing';
    case 'shipped':
      return 'On the way';
    case 'delivered':
      return 'Delivered';
    case 'cancelled':
      return 'Cancelled';
    default:
      throw new Error(`Unsupported order status: ${status}`);
  }
}

const BASE_ORDER_COLUMNS =
  'id, status, subtotal, discount_amount, points_redeemed, shipping_address, created_at, delivered_at';
const FULL_ORDER_COLUMNS =
  `${BASE_ORDER_COLUMNS}, shipping_amount, tax_amount, promo_code, promo_discount_amount, carrier_name, tracking_number, tracking_url`;

type OrderRow = {
  id: string;
  status: string;
  subtotal: number;
  discount_amount: number;
  points_redeemed: number;
  shipping_amount?: number;
  tax_amount?: number;
  promo_code?: string | null;
  promo_discount_amount?: number;
  carrier_name?: string | null;
  tracking_number?: string | null;
  tracking_url?: string | null;
  shipping_address: Json;
  created_at: string;
  delivered_at: string | null;
};

async function mapOrders(rows: OrderRow[]): Promise<Order[]> {
  if (rows.length === 0) return [];
  const client = requireSupabase();
  const [itemsResult, requestsResult, eventsResult] = await Promise.all([
    client.from('order_items')
      .select('order_id, product_id, product_name, product_color, unit_price, quantity')
      .in('order_id', rows.map((row) => row.id)),
    client.from('order_requests')
      .select('id, order_id, request_type, reason, status, admin_note, created_at')
      .in('order_id', rows.map((row) => row.id)),
    client.from('order_status_events')
      .select('id, order_id, status, note, created_at')
      .in('order_id', rows.map((row) => row.id))
      .order('created_at', { ascending: true }),
  ]);
  if (itemsResult.error) throw itemsResult.error;
  if (requestsResult.error) throw requestsResult.error;
  const itemRows = itemsResult.data;
  const requestRows = requestsResult.data;
  const eventRows = eventsResult.error ? [] : eventsResult.data;

  const itemsByOrder = new Map<string, Order['items']>();
  for (const item of itemRows) {
    const list = itemsByOrder.get(item.order_id) ?? [];
    list.push({
      productId: item.product_id,
      name: item.product_name,
      color: item.product_color,
      price: Number(item.unit_price),
      quantity: item.quantity,
    });
    itemsByOrder.set(item.order_id, list);
  }

  const requestsByOrder = new Map<string, OrderRequest[]>();
  for (const request of requestRows) {
    const list = requestsByOrder.get(request.order_id) ?? [];
    list.push({
      id: request.id,
      orderId: request.order_id,
      type: request.request_type,
      reason: request.reason,
      status: request.status,
      adminNote: request.admin_note,
      createdAt: request.created_at,
    });
    requestsByOrder.set(request.order_id, list);
  }

  const eventsByOrder = new Map<string, NonNullable<Order['statusEvents']>>();
  for (const event of eventRows) {
    const list = eventsByOrder.get(event.order_id) ?? [];
    list.push({
      id: event.id,
      status: displayStatus(event.status),
      note: event.note,
      createdAt: event.created_at,
    });
    eventsByOrder.set(event.order_id, list);
  }

  return rows.map((row) => ({
    id: row.id,
    status: displayStatus(row.status),
    subtotal: Number(row.subtotal),
    discountAmount: Number(row.discount_amount),
    pointsRedeemed: row.points_redeemed,
    shippingAmount: row.shipping_amount !== undefined ? Number(row.shipping_amount) : undefined,
    taxAmount: row.tax_amount !== undefined ? Number(row.tax_amount) : undefined,
    promoCode: row.promo_code ?? null,
    promoDiscountAmount: row.promo_discount_amount !== undefined ? Number(row.promo_discount_amount) : undefined,
    carrierName: row.carrier_name ?? null,
    trackingNumber: row.tracking_number ?? null,
    trackingUrl: row.tracking_url ?? null,
    address: addressFromJson(row.shipping_address),
    createdAt: row.created_at,
    deliveredAt: row.delivered_at,
    items: itemsByOrder.get(row.id) ?? [],
    requests: requestsByOrder.get(row.id) ?? [],
    statusEvents: eventsByOrder.get(row.id) ?? [],
  }));
}

export async function listOrders(limit = 50, offset = 0): Promise<Order[]> {
  const safeLimit = Math.min(Math.max(limit, 1), 100);
  const safeOffset = Math.max(offset, 0);
  const client = requireSupabase();
  const full = await client
    .from('orders')
    .select(FULL_ORDER_COLUMNS)
    .order('created_at', { ascending: false })
    .range(safeOffset, safeOffset + safeLimit - 1);
  if (full.error) {
    // Fallback when optional tracking/totals migration hasn't been applied yet.
    const fallback = await client
      .from('orders')
      .select(BASE_ORDER_COLUMNS)
      .order('created_at', { ascending: false })
      .range(safeOffset, safeOffset + safeLimit - 1);
    if (fallback.error) throw fallback.error;
    return mapOrders(fallback.data);
  }
  return mapOrders(full.data);
}

export async function updateOrderTracking(
  orderId: string,
  tracking: { carrierName: string; trackingNumber: string; trackingUrl: string },
): Promise<void> {
  const cleanUrl = tracking.trackingUrl.trim();
  if (cleanUrl && !/^https:\/\//i.test(cleanUrl)) {
    throw new Error('Tracking URL must start with https://');
  }
  const { error } = await requireSupabase()
    .from('orders')
    .update({
      carrier_name: tracking.carrierName.trim() || null,
      tracking_number: tracking.trackingNumber.trim() || null,
      tracking_url: cleanUrl || null,
    })
    .eq('id', orderId);
  if (error) throw error;
}

export async function getOrdersCount(): Promise<number> {
  const { count, error } = await requireSupabase()
    .from('orders')
    .select('id', { count: 'exact', head: true });
  if (error) throw error;
  return count ?? 0;
}

export async function listPurchasedProductIds(): Promise<string[]> {
  const { data, error } = await requireSupabase().rpc('list_purchased_product_ids');
  if (error) throw error;
  return data ?? [];
}

export async function getOrder(orderId: string): Promise<Order | null> {
  const client = requireSupabase();
  const full = await client
    .from('orders')
    .select(FULL_ORDER_COLUMNS)
    .eq('id', orderId)
    .maybeSingle();
  if (full.error) {
    const fallback = await client
      .from('orders')
      .select(BASE_ORDER_COLUMNS)
      .eq('id', orderId)
      .maybeSingle();
    if (fallback.error) throw fallback.error;
    if (!fallback.data) return null;
    const [order] = await mapOrders([fallback.data]);
    return order;
  }
  if (!full.data) return null;
  const [order] = await mapOrders([full.data]);
  return order;
}

export async function createOrder(
  cart: Record<string, number>,
  address: Address,
  pointsToRedeem = 0,
  promoCode?: string | null,
): Promise<string> {
  const items: Json = Object.entries(cart).map(([key, quantity]) => {
    const line = parseCartLineKey(key);
    return {
      product_id: line.productId,
      ...(line.color ? { color: line.color } : {}),
      quantity,
    };
  });
  const shippingAddress: Json = {
    fullName: address.fullName.trim(),
    email: address.email.trim(),
    phone: address.phone.trim(),
    street: address.street.trim(),
    city: address.city.trim(),
    region: address.region.trim(),
    postalCode: address.postalCode.trim(),
  };
  const client = requireSupabase();
  const trimmedPromo = promoCode?.trim().toUpperCase() || null;
  let result = await client.rpc('place_order', {
    p_items: items,
    p_shipping_address: shippingAddress,
    p_points_to_redeem: pointsToRedeem,
    p_promo_code: trimmedPromo,
  });
  if (
    result.error &&
    !trimmedPromo &&
    (result.error.code === 'PGRST202' ||
      /could not find the function/i.test(result.error.message))
  ) {
    // Fallback when migration 202612300003_order_totals_and_promos.sql hasn't been applied yet.
    result = await client.rpc('place_order', {
      p_items: items,
      p_shipping_address: shippingAddress,
      p_points_to_redeem: pointsToRedeem,
    });
  }
  if (result.error) throw result.error;
  clearProductCaches();
  return result.data;
}

async function loadRestockSnapshots(orderId: string) {
  const client = requireSupabase();
  const { data: items, error: itemsError } = await client
    .from('order_items')
    .select('product_id')
    .eq('order_id', orderId);
  if (itemsError) throw itemsError;
  const productIds = [...new Set(items.map((item) => item.product_id))];
  if (!productIds.length) return [];

  const [{ data: variants, error: variantsError }, { data: products, error: productsError }] =
    await Promise.all([
      client.from('product_variants').select('product_id, stock_quantity').in('product_id', productIds).eq('active', true),
      client.from('products').select('id, price, stock_quantity').in('id', productIds),
    ]);
  if (variantsError) throw variantsError;
  if (productsError) throw productsError;

  const variantsByProduct = new Map<string, (number | null)[]>();
  for (const variant of variants) {
    const list = variantsByProduct.get(variant.product_id) ?? [];
    list.push(variant.stock_quantity);
    variantsByProduct.set(variant.product_id, list);
  }

  return products.map((product) => {
    const stocks = variantsByProduct.get(product.id) ?? [];
    const allTracked = stocks.length > 0 && stocks.every((qty) => qty !== null);
    return {
      productId: product.id,
      price: Number(product.price),
      previousStock: allTracked
        ? stocks.reduce<number>((total, qty) => total + (qty ?? 0), 0)
        : product.stock_quantity,
    };
  });
}

export async function updateOrderStatus(
  orderId: string,
  status: 'confirmed' | 'processing' | 'shipped' | 'delivered' | 'cancelled',
): Promise<void> {
  const client = requireSupabase();
  const restockSnapshots = status === 'cancelled'
    ? await loadRestockSnapshots(orderId)
    : [];

  const { error } = await client
    .from('orders')
    .update({ status })
    .eq('id', orderId)
    .select('id')
    .single();
  if (error) throw error;
  if (status === 'cancelled') {
    for (const snapshot of restockSnapshots) invalidateProductCache(snapshot.productId);
    if (!restockSnapshots.length) clearProductCaches();
    await Promise.all(restockSnapshots.map(async (snapshot) => {
      const { error: alertError } = await client.functions.invoke('dispatch-product-alerts', {
        body: {
          productId: snapshot.productId,
          previousPrice: snapshot.price,
          previousStock: snapshot.previousStock,
        },
      });
      if (alertError) {
        throw new Error(`Order was cancelled, but a restock alert failed: ${alertError.message}`);
      }
    }));
  }
}

export async function requestOrderChange(
  orderId: string,
  type: OrderRequest['type'],
  reason: string,
): Promise<void> {
  const { error } = await requireSupabase().rpc('request_order_change', {
    p_order_id: orderId,
    p_request_type: type,
    p_reason: reason.trim(),
  });
  if (error) throw error;
}

export type AdminOrderRequest = OrderRequest & {
  customerId: string;
  orderStatus: Order['status'];
};

export async function listAdminOrderRequests(limit = 30, offset = 0): Promise<AdminOrderRequest[]> {
  const safeLimit = Math.min(Math.max(limit, 1), 100);
  const safeOffset = Math.max(offset, 0);
  const client = requireSupabase();
  const { data: requestRows, error: requestsError } = await client
    .from('order_requests')
    .select('id, order_id, user_id, request_type, reason, status, admin_note, created_at')
    .order('created_at', { ascending: false })
    .range(safeOffset, safeOffset + safeLimit - 1);
  if (requestsError) throw requestsError;
  if (!requestRows.length) return [];

  const { data: orderRows, error: ordersError } = await client
    .from('orders')
    .select('id, status')
    .in('id', [...new Set(requestRows.map((request) => request.order_id))]);
  if (ordersError) throw ordersError;
  const orderStatuses = new Map(orderRows.map((order) => [order.id, displayStatus(order.status)]));
  if (requestRows.some((request) => !orderStatuses.has(request.order_id))) {
    throw new Error('Some order requests refer to orders that could not be loaded.');
  }
  return requestRows.map((request) => {
    const orderStatus = orderStatuses.get(request.order_id);
    if (!orderStatus) throw new Error('An order request has no readable order status.');
    return {
      id: request.id,
      orderId: request.order_id,
      type: request.request_type,
      reason: request.reason,
      status: request.status,
      adminNote: request.admin_note,
      createdAt: request.created_at,
      customerId: request.user_id,
      orderStatus,
    };
  });
}

export async function reviewOrderRequest(
  requestId: string,
  decision: 'approved' | 'rejected',
  adminNote: string,
): Promise<void> {
  const client = requireSupabase();
  let restockSnapshots: { productId: string; price: number; previousStock: number | null }[] = [];
  let cancellationApproved = false;
  if (decision === 'approved') {
    const { data: request, error: requestError } = await client
      .from('order_requests')
      .select('order_id, request_type')
      .eq('id', requestId)
      .single();
    if (requestError) throw requestError;
    if (request.request_type === 'cancellation') {
      cancellationApproved = true;
      restockSnapshots = await loadRestockSnapshots(request.order_id);
    }
  }

  const { error } = await client.rpc('review_order_request', {
    p_request_id: requestId,
    p_decision: decision,
    p_admin_note: adminNote.trim() || null,
  });
  if (error) throw error;
  if (cancellationApproved) {
    for (const snapshot of restockSnapshots) invalidateProductCache(snapshot.productId);
    if (!restockSnapshots.length) clearProductCaches();
  }

  if (decision === 'approved') {
    await Promise.all(restockSnapshots.map(async (snapshot) => {
      const { error: alertError } = await client.functions.invoke('dispatch-product-alerts', {
        body: {
          productId: snapshot.productId,
          previousPrice: snapshot.price,
          previousStock: snapshot.previousStock,
        },
      });
      if (alertError) {
        throw new Error(`Order request was approved, but a restock alert failed: ${alertError.message}`);
      }
    }));
  }
}
