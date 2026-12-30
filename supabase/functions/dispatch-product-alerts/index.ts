import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

type ProductAlert = {
  id: string;
  user_id: string;
  price_below: number | null;
  watch_for_restock: boolean;
};

type PushMessage = {
  alert: ProductAlert;
  tokenId: string;
  token: string;
  title: string;
  body: string;
  priceMatched: boolean;
  restockMatched: boolean;
};

function respond(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return respond(405, { error: 'Method not allowed.' });

  try {
    const authorization = request.headers.get('Authorization');
    if (!authorization?.startsWith('Bearer ')) return respond(401, { error: 'Sign-in required.' });

    const projectUrl = Deno.env.get('SUPABASE_URL');
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!projectUrl || !anonKey || !serviceRoleKey) {
      return respond(500, { error: 'Supabase function secrets are not configured.' });
    }

    const callerClient = createClient(projectUrl, anonKey, {
      global: { headers: { Authorization: authorization } },
    });
    const { data: authData, error: authError } = await callerClient.auth.getUser();
    if (authError || !authData.user) return respond(401, { error: 'Your session is not valid.' });
    const roles = authData.user.app_metadata?.roles;
    if (!Array.isArray(roles) || !roles.includes('admin')) {
      return respond(403, { error: 'Only store administrators can dispatch product alerts.' });
    }

    const payload: unknown = await request.json();
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return respond(400, { error: 'A product alert event is required.' });
    }
    const { productId, previousPrice, previousStock } = payload as Record<string, unknown>;
    if (
      typeof productId !== 'string' ||
      !productId ||
      typeof previousPrice !== 'number' ||
      !Number.isFinite(previousPrice) ||
      !(previousStock === null || (typeof previousStock === 'number' && Number.isInteger(previousStock)))
    ) {
      return respond(400, { error: 'The product alert event is invalid.' });
    }

    const adminClient = createClient(projectUrl, serviceRoleKey);
    const { data: product, error: productError } = await adminClient
      .from('products')
      .select('id, name, price, stock_quantity')
      .eq('id', productId)
      .single();
    if (productError) throw productError;

    const { data: variants, error: variantError } = await adminClient
      .from('product_variants')
      .select('stock_quantity')
      .eq('product_id', productId)
      .eq('active', true);
    if (variantError) throw variantError;

    const { data: alerts, error: alertsError } = await adminClient
      .from('product_alerts')
      .select('id, user_id, price_below, watch_for_restock')
      .eq('product_id', productId);
    if (alertsError) throw alertsError;

    const nextPrice = Number(product.price);
    const hasCompleteVariantStock = variants.length > 0 &&
      variants.every((variant) => variant.stock_quantity !== null);
    const nextStock = hasCompleteVariantStock
      ? variants.reduce((total, variant) => total + (variant.stock_quantity ?? 0), 0)
      : product.stock_quantity;
    const { data: tokens, error: tokensError } = alerts.length
      ? await adminClient
        .from('push_tokens')
        .select('id, user_id, expo_push_token')
        .in('user_id', alerts.map((alert) => alert.user_id))
      : { data: [], error: null };
    if (tokensError) throw tokensError;

    const messages: PushMessage[] = [];
    for (const alert of alerts as ProductAlert[]) {
      const priceMatched = alert.price_below !== null &&
        nextPrice < Number(alert.price_below) &&
        previousPrice > nextPrice;
      const restockMatched = alert.watch_for_restock &&
        previousStock !== null &&
        previousStock <= 0 &&
        nextStock !== null &&
        nextStock > 0;
      if (!priceMatched && !restockMatched) continue;

      const title = priceMatched && restockMatched
        ? `${product.name} is back and on sale`
        : priceMatched
          ? `A price drop on ${product.name}`
          : `${product.name} is back in stock`;
      const body = priceMatched && restockMatched
        ? `Now $${nextPrice.toFixed(2)} and available to order.`
        : priceMatched
          ? `Now $${nextPrice.toFixed(2)} — below your alert price.`
          : 'It is available again. Take another look.';

      for (const token of (tokens ?? []).filter((row) => row.user_id === alert.user_id)) {
        messages.push({
          alert,
          tokenId: token.id,
          token: token.expo_push_token,
          title,
          body,
          priceMatched,
          restockMatched,
        });
      }
    }

    const deliveredAlertIds = new Set<string>();
    const failedTickets: { message: PushMessage; details: string }[] = [];
    const invalidTokenIds = new Set<string>();
    for (let offset = 0; offset < messages.length; offset += 100) {
      const batch = messages.slice(offset, offset + 100);
      const response = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Accept-Encoding': 'gzip, deflate',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(batch.map((message) => ({
          to: message.token,
          sound: 'default',
          title: message.title,
          body: message.body,
          data: { productId },
          channelId: 'default',
        }))),
      });
      if (!response.ok) {
        throw new Error(`Expo Push API returned HTTP ${response.status}.`);
      }

      const result: unknown = await response.json();
      if (!result || typeof result !== 'object' || !Array.isArray((result as { data?: unknown }).data)) {
        throw new Error('Expo Push API returned an invalid ticket response.');
      }
      const tickets = (result as { data: { status?: string; details?: { error?: string }; message?: string }[] }).data;
      if (tickets.length !== batch.length) throw new Error('Expo Push API returned an incomplete ticket response.');
      tickets.forEach((ticket, index) => {
        const message = batch[index];
        if (ticket.status === 'ok') {
          deliveredAlertIds.add(message.alert.id);
          return;
        }
        if (ticket.details?.error === 'DeviceNotRegistered') invalidTokenIds.add(message.tokenId);
        failedTickets.push({ message, details: ticket.message ?? 'Push ticket failed.' });
      });
    }

    if (invalidTokenIds.size) {
      const { error } = await adminClient.from('push_tokens').delete().in('id', [...invalidTokenIds]);
      if (error) throw error;
    }

    for (const alert of alerts as ProductAlert[]) {
      if (!deliveredAlertIds.has(alert.id)) continue;
      const matchedMessages = messages.filter((message) => message.alert.id === alert.id);
      const priceWasMatched = matchedMessages.some((message) => message.priceMatched);
      const restockWasMatched = matchedMessages.some((message) => message.restockMatched);
      const nextPriceAlert = priceWasMatched ? null : alert.price_below;
      const nextRestockAlert = alert.watch_for_restock && !restockWasMatched;
      if (nextPriceAlert === null && !nextRestockAlert) {
        const { error } = await adminClient.from('product_alerts').delete().eq('id', alert.id);
        if (error) throw error;
      } else {
        const { error } = await adminClient
          .from('product_alerts')
          .update({
            price_below: nextPriceAlert,
            watch_for_restock: nextRestockAlert,
            last_notified_at: new Date().toISOString(),
          })
          .eq('id', alert.id);
        if (error) throw error;
      }
    }

    if (failedTickets.length) {
      console.error('Some Expo push tickets failed.', failedTickets);
      return respond(502, { error: 'Some product alerts could not be delivered.' });
    }
    return respond(200, { sent: deliveredAlertIds.size });
  } catch (error) {
    console.error('Product alert dispatch failed.', error);
    return respond(500, { error: error instanceof Error ? error.message : 'Product alerts could not be dispatched.' });
  }
});
