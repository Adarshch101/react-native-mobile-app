alter table public.products
  add column if not exists maker text,
  add column if not exists origin text,
  add column if not exists care text,
  add column if not exists dimensions text,
  add column if not exists impact_claim text,
  add column if not exists impact_evidence_url text,
  add column if not exists delivery_summary text,
  add column if not exists returns_summary text,
  add column if not exists stock_quantity integer
    check (stock_quantity is null or stock_quantity >= 0);

create or replace function public.place_order(
  p_items jsonb,
  p_shipping_address jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_order_id uuid := gen_random_uuid();
  v_subtotal numeric(10, 2);
  v_address_fields text[] := array[
    'fullName', 'email', 'phone', 'street', 'city', 'region', 'postalCode'
  ];
begin
  if v_user_id is null then
    raise exception 'Sign in before placing an order.';
  end if;

  if coalesce(jsonb_typeof(p_items), 'null') <> 'array' then
    raise exception 'Cart items must be provided as an array.';
  end if;

  if jsonb_array_length(p_items) = 0 then
    raise exception 'Your cart is empty.';
  end if;

  if jsonb_typeof(p_shipping_address) <> 'object'
    or exists (
      select 1
      from unnest(v_address_fields) as required(field_name)
      where coalesce(trim(p_shipping_address ->> field_name), '') = ''
    )
    or lower(p_shipping_address ->> 'email') !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'A complete delivery address with a valid email is required.';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_items) as item
    where coalesce(jsonb_typeof(item -> 'product_id'), '') <> 'string'
      or coalesce(item ->> 'product_id', '') = ''
      or coalesce(item ->> 'quantity', '') !~ '^[1-9][0-9]*$'
  ) then
    raise exception 'Cart items must contain product IDs and positive whole-number quantities.';
  end if;

  if exists (
    select 1
    from (
      select item ->> 'product_id' as product_id,
        sum((item ->> 'quantity')::integer) as quantity
      from jsonb_array_elements(p_items) as item
      group by item ->> 'product_id'
    ) requested
    left join public.products p on p.id = requested.product_id and p.active
    where p.id is null or requested.quantity > 50
  ) then
    raise exception 'One or more products are unavailable or exceed the per-product limit.';
  end if;

  perform p.id
  from public.products p
  join (
    select item ->> 'product_id' as product_id,
      sum((item ->> 'quantity')::integer) as quantity
    from jsonb_array_elements(p_items) as item
    group by item ->> 'product_id'
  ) requested on requested.product_id = p.id
  where p.stock_quantity is not null
  order by p.id
  for update of p;

  if exists (
    select 1
    from (
      select item ->> 'product_id' as product_id,
        sum((item ->> 'quantity')::integer) as quantity
      from jsonb_array_elements(p_items) as item
      group by item ->> 'product_id'
    ) requested
    join public.products p on p.id = requested.product_id and p.active
    where p.stock_quantity is not null
      and requested.quantity > p.stock_quantity
  ) then
    raise exception 'One or more products do not have enough stock.';
  end if;

  select sum(p.price * requested.quantity)
  into v_subtotal
  from (
    select item ->> 'product_id' as product_id,
      sum((item ->> 'quantity')::integer) as quantity
    from jsonb_array_elements(p_items) as item
    group by item ->> 'product_id'
  ) requested
  join public.products p on p.id = requested.product_id and p.active;

  insert into public.orders (id, user_id, subtotal, shipping_address)
  values (v_order_id, v_user_id, v_subtotal, p_shipping_address);

  insert into public.order_items (order_id, product_id, product_name, unit_price, quantity)
  select v_order_id, p.id, p.name, p.price, requested.quantity
  from (
    select item ->> 'product_id' as product_id,
      sum((item ->> 'quantity')::integer)::integer as quantity
    from jsonb_array_elements(p_items) as item
    group by item ->> 'product_id'
  ) requested
  join public.products p on p.id = requested.product_id and p.active;

  update public.products p
  set stock_quantity = p.stock_quantity - requested.quantity
  from (
    select item ->> 'product_id' as product_id,
      sum((item ->> 'quantity')::integer)::integer as quantity
    from jsonb_array_elements(p_items) as item
    group by item ->> 'product_id'
  ) requested
  where p.id = requested.product_id and p.stock_quantity is not null;

  return v_order_id;
end;
$$;

create table public.product_alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  product_id text not null references public.products (id) on delete cascade,
  price_below numeric(10, 2) check (price_below is null or price_below >= 0),
  watch_for_restock boolean not null default false,
  last_notified_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, product_id),
  check (price_below is not null or watch_for_restock)
);

create table public.push_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  expo_push_token text not null,
  platform text not null check (platform in ('ios', 'android')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, expo_push_token)
);

create index product_alerts_product_idx on public.product_alerts (product_id);
create index push_tokens_user_idx on public.push_tokens (user_id);

alter table public.product_alerts enable row level security;
alter table public.push_tokens enable row level security;

create policy "Users manage their own product alerts"
  on public.product_alerts for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users manage their own push tokens"
  on public.push_tokens for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.product_alerts to authenticated;
grant select, insert, update, delete on public.push_tokens to authenticated;
