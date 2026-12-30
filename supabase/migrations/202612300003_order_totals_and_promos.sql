-- Extend place_order to validate promo codes atomically and persist
-- shipping_amount, tax_amount, promo_code, and promo_discount_amount on orders.
-- Note: do NOT add DEFAULT NULL to p_promo_code, or Postgres treats the 3-arg
-- call public.place_order(jsonb, jsonb, integer) as ambiguous.
drop function if exists public.place_order(jsonb, jsonb, integer, text);

create or replace function public.place_order(
  p_items jsonb,
  p_shipping_address jsonb,
  p_points_to_redeem integer,
  p_promo_code text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_order_id uuid;
  v_subtotal numeric(10, 2);
  v_points_discount numeric(10, 2);
  v_promo public.promo_codes%rowtype;
  v_applied_code text := null;
  v_promo_discount numeric(10, 2) := 0;
  v_taxable numeric(10, 2);
  v_shipping numeric(10, 2);
  v_tax numeric(10, 2);
begin
  if v_user_id is null then
    raise exception 'Sign in before placing an order.';
  end if;

  -- Reuse existing stock, address, and loyalty redemption logic.
  v_order_id := public.place_order(p_items, p_shipping_address, p_points_to_redeem);

  select o.subtotal, o.discount_amount
  into v_subtotal, v_points_discount
  from public.orders o
  where o.id = v_order_id and o.user_id = v_user_id;

  if coalesce(trim(p_promo_code), '') <> '' then
    select * into v_promo
    from public.promo_codes p
    where p.code = upper(trim(p_promo_code))
      and p.active
      and (p.expires_at is null or p.expires_at > now())
      and (p.max_uses is null or p.uses_count < p.max_uses)
    for update;

    if not found then
      raise exception 'That promo code is invalid or expired.';
    end if;

    if v_subtotal < v_promo.min_subtotal then
      raise exception 'Order does not meet the minimum subtotal of $% for this promo code.', v_promo.min_subtotal;
    end if;

    v_applied_code := v_promo.code;
    v_promo_discount := case
      when v_promo.discount_type = 'percent'
        then round(least(greatest(v_subtotal - v_points_discount, 0), v_subtotal * least(v_promo.discount_value, 100) / 100), 2)
      else round(least(greatest(v_subtotal - v_points_discount, 0), v_promo.discount_value), 2)
    end;

    update public.promo_codes
    set uses_count = uses_count + 1
    where code = v_applied_code;
  end if;

  v_taxable := greatest(v_subtotal - v_points_discount - v_promo_discount, 0);
  v_shipping := case when v_subtotal = 0 or v_subtotal >= 75 then 0 else 6 end;
  v_tax := round(v_taxable * 0.08, 2);

  update public.orders
  set
    promo_code = v_applied_code,
    promo_discount_amount = v_promo_discount,
    shipping_amount = v_shipping,
    tax_amount = v_tax
  where id = v_order_id and user_id = v_user_id;

  return v_order_id;
end;
$$;

revoke all on function public.place_order(jsonb, jsonb, integer, text) from public, anon;
grant execute on function public.place_order(jsonb, jsonb, integer, text) to authenticated;
