-- Backend & operational reliability upgrades (non-payment):
-- 1. Persist shipping_amount, tax_amount, promo_code, and tracking fields on orders
-- 2. Order status event timestamps table + trigger
-- 3. Promo / coupon codes table + validate_promo_code RPC
-- 4. Per-color variant image_url on product_variants
-- 5. In-app user_notifications inbox table + order status trigger
-- 6. Keep profiles address synced when a default user_address is saved

-- 1. Orders columns
alter table public.orders
  add column if not exists shipping_amount numeric(10, 2) not null default 0 check (shipping_amount >= 0),
  add column if not exists tax_amount numeric(10, 2) not null default 0 check (tax_amount >= 0),
  add column if not exists promo_code text,
  add column if not exists promo_discount_amount numeric(10, 2) not null default 0 check (promo_discount_amount >= 0),
  add column if not exists carrier_name text,
  add column if not exists tracking_number text,
  add column if not exists tracking_url text;

-- 2. Per-color variant images
alter table public.product_variants
  add column if not exists image_url text;

-- 3. Order status events history
create table if not exists public.order_status_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  status text not null check (status in ('confirmed', 'processing', 'shipped', 'delivered', 'cancelled')),
  note text,
  created_at timestamptz not null default now()
);

create index if not exists order_status_events_order_idx
  on public.order_status_events (order_id, created_at asc);

alter table public.order_status_events enable row level security;

drop policy if exists "Users read status events for their own orders" on public.order_status_events;
create policy "Users read status events for their own orders"
  on public.order_status_events for select
  to authenticated
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_id and o.user_id = (select auth.uid())
    )
  );

drop policy if exists "Admins read all order status events" on public.order_status_events;
create policy "Admins read all order status events"
  on public.order_status_events for select
  to authenticated
  using (coalesce(auth.jwt() -> 'app_metadata' -> 'roles', '[]'::jsonb) ? 'admin');

grant select on public.order_status_events to authenticated;

create or replace function public.record_order_status_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into public.order_status_events (order_id, status)
    values (new.id, new.status);
  end if;
  return new;
end;
$$;

drop trigger if exists orders_record_status_event_insert on public.orders;
create trigger orders_record_status_event_insert
  after insert on public.orders
  for each row execute function public.record_order_status_event();

drop trigger if exists orders_record_status_event_update on public.orders;
create trigger orders_record_status_event_update
  after update of status on public.orders
  for each row execute function public.record_order_status_event();

-- Backfill initial confirmed event for existing orders missing events
insert into public.order_status_events (order_id, status, created_at)
select o.id, o.status, o.created_at
from public.orders o
where not exists (
  select 1 from public.order_status_events e where e.order_id = o.id
);

-- 4. Promo / coupon codes
create table if not exists public.promo_codes (
  code text primary key check (code = upper(trim(code)) and char_length(code) between 3 and 32),
  discount_type text not null check (discount_type in ('percent', 'fixed')),
  discount_value numeric(10, 2) not null check (discount_value > 0),
  min_subtotal numeric(10, 2) not null default 0 check (min_subtotal >= 0),
  max_uses integer check (max_uses is null or max_uses > 0),
  uses_count integer not null default 0 check (uses_count >= 0),
  expires_at timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.promo_codes enable row level security;

drop policy if exists "Admins manage promo codes" on public.promo_codes;
create policy "Admins manage promo codes"
  on public.promo_codes for all
  to authenticated
  using (coalesce(auth.jwt() -> 'app_metadata' -> 'roles', '[]'::jsonb) ? 'admin')
  with check (coalesce(auth.jwt() -> 'app_metadata' -> 'roles', '[]'::jsonb) ? 'admin');

grant select, insert, update, delete on public.promo_codes to authenticated;

create or replace function public.validate_promo_code(
  p_code text,
  p_subtotal numeric
)
returns table (
  code text,
  discount_type text,
  discount_value numeric,
  discount_amount numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_promo public.promo_codes%rowtype;
  v_discount numeric(10, 2);
begin
  if auth.uid() is null then
    raise exception 'Sign in to apply a promo code.';
  end if;

  select * into v_promo
  from public.promo_codes p
  where p.code = upper(trim(coalesce(p_code, '')))
    and p.active
    and (p.expires_at is null or p.expires_at > now())
    and (p.max_uses is null or p.uses_count < p.max_uses);

  if not found then
    raise exception 'That promo code is invalid or expired.';
  end if;

  if coalesce(p_subtotal, 0) < v_promo.min_subtotal then
    raise exception 'Add more items to meet the minimum subtotal of $% for this code.', v_promo.min_subtotal;
  end if;

  v_discount := case
    when v_promo.discount_type = 'percent'
      then round(least(p_subtotal, p_subtotal * least(v_promo.discount_value, 100) / 100), 2)
    else round(least(p_subtotal, v_promo.discount_value), 2)
  end;

  return query select v_promo.code, v_promo.discount_type, v_promo.discount_value, v_discount;
end;
$$;

revoke all on function public.validate_promo_code(text, numeric) from public, anon;
grant execute on function public.validate_promo_code(text, numeric) to authenticated;

-- Sample welcome promo code (idempotent)
insert into public.promo_codes (code, discount_type, discount_value, min_subtotal)
values ('WELCOME10', 'percent', 10, 25)
on conflict (code) do nothing;

-- 5. In-app user notifications inbox
create table if not exists public.user_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  body text not null,
  kind text not null default 'order' check (kind in ('order', 'promo', 'alert', 'loyalty', 'system')),
  related_path text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists user_notifications_user_created_idx
  on public.user_notifications (user_id, created_at desc);

alter table public.user_notifications enable row level security;

drop policy if exists "Users read their own notifications" on public.user_notifications;
create policy "Users read their own notifications"
  on public.user_notifications for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users update their own notifications" on public.user_notifications;
create policy "Users update their own notifications"
  on public.user_notifications for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users delete their own notifications" on public.user_notifications;
create policy "Users delete their own notifications"
  on public.user_notifications for delete
  to authenticated
  using ((select auth.uid()) = user_id);

grant select, update, delete on public.user_notifications to authenticated;

create or replace function public.notify_user_on_order_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_label text;
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    v_label := case new.status
      when 'confirmed' then 'Order confirmed'
      when 'processing' then 'Order is being prepared'
      when 'shipped' then 'Order is on the way'
      when 'delivered' then 'Order delivered'
      when 'cancelled' then 'Order cancelled'
      else 'Order update'
    end;
    insert into public.user_notifications (user_id, title, body, kind, related_path)
    values (
      new.user_id,
      v_label,
      format('Order %s is now %s.', left(new.id::text, 8), new.status),
      'order',
      '/orders/' || new.id::text
    );
  end if;
  return new;
end;
$$;

drop trigger if exists orders_notify_user_insert on public.orders;
create trigger orders_notify_user_insert
  after insert on public.orders
  for each row execute function public.notify_user_on_order_status();

drop trigger if exists orders_notify_user_update on public.orders;
create trigger orders_notify_user_update
  after update of status on public.orders
  for each row execute function public.notify_user_on_order_status();

-- 6. Sync default saved address back to profiles so both stay unified
create or replace function public.sync_default_address_to_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.is_default then
    update public.profiles
    set
      full_name = new.full_name,
      phone = new.phone,
      street = new.street,
      city = new.city,
      region = new.region,
      postal_code = new.postal_code,
      updated_at = now()
    where id = new.user_id;
  end if;
  return new;
end;
$$;

drop trigger if exists user_addresses_sync_default_profile on public.user_addresses;
create trigger user_addresses_sync_default_profile
  after insert or update on public.user_addresses
  for each row execute function public.sync_default_address_to_profile();
