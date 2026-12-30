import type { Json } from '../lib/database.types';
import { requireSupabase } from '../lib/supabase';
import type { Address, Order, OrderRequest } from '../store/commerce';
import { parseCartLineKey } from '../store/commerce';
import { clearProductCaches } from './products-api';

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

async function mapOrders(
  rows: {
    id: string;
    status: string;
    subtotal: number;
    discount_amount: number;
    points_redeemed: number;
    shipping_address: Json;
    created_at: string;
    delivered_at: string | null;
  }[],
): Promise<Order[]> {
  if (rows.length === 0) return [];
  const client = requireSupabase();
  const [itemsResult, requestsResult] = await Promise.all([
    client.from('order_items')
      .select('order_id, product_id, product_name, product_color, unit_price, quantity')
      .in('order_id', rows.map((row) => row.id)),
    client.from('order_requests')
      .select('id, order_id, request_type, reason, status, admin_note, created_at')
      .in('order_id', rows.map((row) => row.id)),
  ]);
  if (itemsResult.error) throw itemsResult.error;
  if (requestsResult.error) throw requestsResult.error;
  const itemRows = itemsResult.data;
  const requestRows = requestsResult.data;

  return rows.map((row) => ({
    id: row.id,
    status: displayStatus(row.status),
    subtotal: Number(row.subtotal),
    discountAmount: Number(row.discount_amount),
    pointsRedeemed: row.points_redeemed,
    address: addressFromJson(row.shipping_address),
    createdAt: row.created_at,
    deliveredAt: row.delivered_at,
    items: itemRows
      .filter((item) => item.order_id === row.id)
      .map((item) => ({
        productId: item.product_id,
        name: item.product_name,
        color: item.product_color,
        price: Number(item.unit_price),
        quantity: item.quantity,
      })),
    requests: requestRows
      .filter((request) => request.order_id === row.id)
      .map((request): OrderRequest => ({
        id: request.id,
        orderId: request.order_id,
        type: request.request_type,
        reason: request.reason,
        status: request.status,
        adminNote: request.admin_note,
        createdAt: request.created_at,
      })),
  }));
}

export async function listOrders(): Promise<Order[]> {
  const { data, error } = await requireSupabase()
    .from('orders')
    .select('id, status, subtotal, discount_amount, points_redeemed, shipping_address, created_at, delivered_at')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return mapOrders(data);
}

export async function getOrder(orderId: string): Promise<Order | null> {
  const { data, error } = await requireSupabase()
    .from('orders')
    .select('id, status, subtotal, discount_amount, points_redeemed, shipping_address, created_at, delivered_at')
    .eq('id', orderId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const [order] = await mapOrders([data]);
  return order;
}

export async function createOrder(
  cart: Record<string, number>,
  address: Address,
  pointsToRedeem = 0,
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
  const { data, error } = await requireSupabase().rpc('place_order', {
    p_items: items,
    p_shipping_address: shippingAddress,
    p_points_to_redeem: pointsToRedeem,
  });
  if (error) throw error;
  clearProductCaches();
  return data;
}

export async function updateOrderStatus(
  orderId: string,
  status: 'confirmed' | 'processing' | 'shipped' | 'delivered' | 'cancelled',
): Promise<void> {
  const client = requireSupabase();
  let restockSnapshots: { productId: string; price: number; previousStock: number | null }[] = [];
  if (status === 'cancelled') {
    const { data: items, error: itemsError } = await client
      .from('order_items')
      .select('product_id')
      .eq('order_id', orderId);
    if (itemsError) throw itemsError;
    const productIds = [...new Set(items.map((item) => item.product_id))];
    restockSnapshots = await Promise.all(productIds.map(async (productId) => {
      const [{ data: variants, error: variantsError }, { data: product, error: productError }] =
        await Promise.all([
          client.from('product_variants').select('stock_quantity').eq('product_id', productId).eq('active', true),
          client.from('products').select('price, stock_quantity').eq('id', productId).single(),
        ]);
      if (variantsError) throw variantsError;
      if (productError) throw productError;
      const allTracked = variants.length > 0 &&
        variants.every((variant) => variant.stock_quantity !== null);
      return {
        productId,
        price: Number(product.price),
        previousStock: allTracked
          ? variants.reduce((total, variant) => total + (variant.stock_quantity ?? 0), 0)
          : product.stock_quantity,
      };
    }));
  }

  const { error } = await client
    .from('orders')
    .update({ status })
    .eq('id', orderId)
    .select('id')
    .single();
  if (error) throw error;
  if (status === 'cancelled') clearProductCaches();
  if (status === 'cancelled') {
    for (const snapshot of restockSnapshots) {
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
    }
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

export async function listAdminOrderRequests(): Promise<AdminOrderRequest[]> {
  const client = requireSupabase();
  const { data: requestRows, error: requestsError } = await client
    .from('order_requests')
    .select('id, order_id, user_id, request_type, reason, status, admin_note, created_at')
    .order('created_at', { ascending: false });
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
      const { data: items, error: itemsError } = await client
        .from('order_items')
        .select('product_id')
        .eq('order_id', request.order_id);
      if (itemsError) throw itemsError;
      const productIds = [...new Set(items.map((item) => item.product_id))];
      const snapshots = await Promise.all(productIds.map(async (productId) => {
        const [{ data: variants, error: variantsError }, { data: product, error: productError }] =
          await Promise.all([
            client.from('product_variants').select('stock_quantity').eq('product_id', productId).eq('active', true),
            client.from('products').select('price, stock_quantity').eq('id', productId).single(),
          ]);
        if (variantsError) throw variantsError;
        if (productError) throw productError;
        const allTracked = variants.length > 0 &&
          variants.every((variant) => variant.stock_quantity !== null);
        return {
          productId,
          price: Number(product.price),
          previousStock: allTracked
            ? variants.reduce((total, variant) => total + (variant.stock_quantity ?? 0), 0)
            : product.stock_quantity,
        };
      }));
      restockSnapshots = snapshots;
    }
  }

  const { error } = await client.rpc('review_order_request', {
    p_request_id: requestId,
    p_decision: decision,
    p_admin_note: adminNote.trim() || null,
  });
  if (error) throw error;
  if (cancellationApproved) clearProductCaches();

  if (decision === 'approved') {
    for (const snapshot of restockSnapshots) {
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
    }
  }
}
