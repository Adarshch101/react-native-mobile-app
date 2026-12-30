create table public.product_variants (
  product_id text not null references public.products (id) on delete cascade,
  color text not null check (char_length(trim(color)) between 1 and 80),
  stock_quantity integer check (stock_quantity is null or stock_quantity >= 0),
  active boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (product_id, color)
);

insert into public.product_variants (product_id, color)
select p.id, variant.color
from public.products p
cross join lateral unnest(
  case when cardinality(p.colors) = 0 then array['Default']::text[] else p.colors end
) as variant(color)
on conflict (product_id, color) do nothing;

create or replace function public.sync_product_variants()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_colors text[];
begin
  v_colors := case
    when cardinality(new.colors) = 0 then array['Default']::text[]
    else new.colors
  end;
  insert into public.product_variants (product_id, color, active)
  select new.id, variant.color, new.active
  from unnest(v_colors) as variant(color)
  on conflict (product_id, color) do update set active = excluded.active;

  update public.product_variants v
  set active = new.active and v.color = any(v_colors), updated_at = now()
  where v.product_id = new.id;
  delete from public.user_cart_items c
  where c.product_id = new.id
    and not exists (
      select 1 from public.product_variants v
      where v.product_id = c.product_id
        and v.color = c.color
        and v.active
    );
  return new;
end;
$$;

create trigger products_sync_variants_insert
  after insert on public.products
  for each row execute function public.sync_product_variants();

create trigger products_sync_variants_update
  after update of colors on public.products
  for each row execute function public.sync_product_variants();

create trigger products_sync_variants_active
  after update of active on public.products
  for each row execute function public.sync_product_variants();

alter table public.order_items
  add column if not exists product_color text;

alter table public.orders
  add column if not exists delivered_at timestamptz;

create or replace function public.set_order_delivered_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'delivered'
    and old.status is distinct from new.status
    and new.delivered_at is null then
    new.delivered_at := now();
  end if;
  return new;
end;
$$;

create trigger orders_set_delivered_at
  before update of status on public.orders
  for each row execute function public.set_order_delivered_at();

create or replace function public.validate_order_status_transition()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status is distinct from old.status
    and not (
      (old.status = 'confirmed' and new.status in ('processing', 'cancelled'))
      or (old.status = 'processing' and new.status in ('shipped', 'cancelled'))
      or (old.status = 'shipped' and new.status = 'delivered')
    ) then
    raise exception 'The order cannot move from % to %.', old.status, new.status;
  end if;
  return new;
end;
$$;

create trigger orders_validate_status_transition
  before update of status on public.orders
  for each row execute function public.validate_order_status_transition();

create or replace function public.restore_stock_when_order_cancelled()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status is distinct from 'cancelled' and new.status = 'cancelled' then
    update public.product_variants v
    set stock_quantity = v.stock_quantity + oi.quantity, updated_at = now()
    from public.order_items oi
    where oi.order_id = new.id
      and oi.product_color is not null
      and v.product_id = oi.product_id
      and v.color = oi.product_color
      and v.stock_quantity is not null;

    update public.products p
    set stock_quantity = p.stock_quantity + totals.quantity
    from (
      select oi.product_id, sum(oi.quantity)::integer as quantity
      from public.order_items oi
      left join public.product_variants v
        on v.product_id = oi.product_id and v.color = oi.product_color
      where oi.order_id = new.id
        and (oi.product_color is null or v.stock_quantity is null)
      group by oi.product_id
    ) totals
    where p.id = totals.product_id and p.stock_quantity is not null;
  end if;
  return new;
end;
$$;

create trigger orders_restore_stock_on_cancel
  after update of status on public.orders
  for each row execute function public.restore_stock_when_order_cancelled();

create table public.user_addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  label text not null default 'Home' check (char_length(trim(label)) between 1 and 40),
  full_name text not null,
  email text not null,
  phone text not null,
  street text not null,
  city text not null,
  region text not null,
  postal_code text not null,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    char_length(trim(full_name)) > 0
    and char_length(trim(email)) > 0
    and char_length(trim(phone)) > 0
    and char_length(trim(street)) > 0
    and char_length(trim(city)) > 0
    and char_length(trim(region)) > 0
    and char_length(trim(postal_code)) > 0
  )
);

create unique index user_addresses_one_default_idx
  on public.user_addresses (user_id) where is_default;
create index user_addresses_user_created_idx
  on public.user_addresses (user_id, created_at);

insert into public.user_addresses
  (user_id, label, full_name, email, phone, street, city, region, postal_code, is_default)
select p.id, 'Home', p.full_name, coalesce(u.email, ''), p.phone, p.street,
  p.city, p.region, p.postal_code, true
from public.profiles p
join auth.users u on u.id = p.id
where coalesce(trim(p.full_name), '') <> ''
  and coalesce(trim(p.phone), '') <> ''
  and coalesce(trim(p.street), '') <> ''
  and coalesce(trim(p.city), '') <> ''
  and coalesce(trim(p.region), '') <> ''
  and coalesce(trim(p.postal_code), '') <> ''
  and coalesce(trim(u.email), '') <> '';

create table public.user_cart_items (
  user_id uuid not null references auth.users (id) on delete cascade,
  product_id text not null,
  color text not null,
  quantity integer not null check (quantity between 1 and 50),
  updated_at timestamptz not null default now(),
  primary key (user_id, product_id, color),
  foreign key (product_id, color)
    references public.product_variants (product_id, color) on delete cascade
);

create table public.user_wishlist (
  user_id uuid not null references auth.users (id) on delete cascade,
  product_id text not null references public.products (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, product_id)
);

create index user_cart_items_user_idx on public.user_cart_items (user_id);
create index user_wishlist_user_idx on public.user_wishlist (user_id);

create table public.store_settings (
  singleton boolean primary key default true check (singleton),
  min_delivery_business_days integer,
  max_delivery_business_days integer,
  updated_at timestamptz not null default now(),
  check (
    (min_delivery_business_days is null and max_delivery_business_days is null)
    or (
      min_delivery_business_days between 0 and 365
      and max_delivery_business_days between min_delivery_business_days and 365
    )
  )
);

insert into public.store_settings (singleton) values (true)
on conflict (singleton) do nothing;

create table public.order_requests (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  request_type text not null check (request_type in ('cancellation', 'return')),
  reason text not null check (char_length(trim(reason)) between 1 and 2000),
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  admin_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (order_id, request_type)
);

create index order_requests_user_created_idx
  on public.order_requests (user_id, created_at desc);
create index order_requests_pending_idx
  on public.order_requests (created_at) where status = 'pending';

alter table public.product_variants enable row level security;
alter table public.user_addresses enable row level security;
alter table public.user_cart_items enable row level security;
alter table public.user_wishlist enable row level security;
alter table public.store_settings enable row level security;
alter table public.order_requests enable row level security;

create policy "Active product variants are readable"
  on public.product_variants for select
  using (
    active and exists (
      select 1 from public.products p where p.id = product_id and p.active
    )
  );

create policy "Admins manage product variants"
  on public.product_variants for all
  to authenticated
  using (coalesce(auth.jwt() -> 'app_metadata' -> 'roles', '[]'::jsonb) ? 'admin')
  with check (coalesce(auth.jwt() -> 'app_metadata' -> 'roles', '[]'::jsonb) ? 'admin');

create policy "Users manage their own addresses"
  on public.user_addresses for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users manage their own cart"
  on public.user_cart_items for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users manage their own wishlist"
  on public.user_wishlist for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Delivery settings are readable"
  on public.store_settings for select
  using (true);

create policy "Admins update delivery settings"
  on public.store_settings for update
  to authenticated
  using (coalesce(auth.jwt() -> 'app_metadata' -> 'roles', '[]'::jsonb) ? 'admin')
  with check (coalesce(auth.jwt() -> 'app_metadata' -> 'roles', '[]'::jsonb) ? 'admin');

create policy "Users read their own order requests"
  on public.order_requests for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Admins read all order requests"
  on public.order_requests for select
  to authenticated
  using (coalesce(auth.jwt() -> 'app_metadata' -> 'roles', '[]'::jsonb) ? 'admin');

create policy "Customers request eligible order changes"
  on public.order_requests for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and status = 'pending'
    and admin_note is null
    and exists (
      select 1 from public.orders o
      where o.id = order_id
        and o.user_id = (select auth.uid())
        and (
          (request_type = 'cancellation' and o.status in ('confirmed', 'processing'))
          or (
            request_type = 'return'
            and o.status = 'delivered'
            and o.delivered_at is not null
            and o.delivered_at >= now() - interval '30 days'
            and o.delivered_at <= now()
          )
        )
    )
  );

create policy "Admins review order requests"
  on public.order_requests for update
  to authenticated
  using (coalesce(auth.jwt() -> 'app_metadata' -> 'roles', '[]'::jsonb) ? 'admin')
  with check (coalesce(auth.jwt() -> 'app_metadata' -> 'roles', '[]'::jsonb) ? 'admin');

grant select on public.product_variants to anon, authenticated;
grant select, insert, update, delete on public.user_addresses to authenticated;
grant select, insert, update, delete on public.user_cart_items to authenticated;
grant select, insert, update, delete on public.user_wishlist to authenticated;
grant select on public.store_settings to anon, authenticated;
grant update on public.store_settings to authenticated;
grant select, insert, update on public.order_requests to authenticated;

create or replace function public.merge_shopping_data(
  p_cart jsonb,
  p_wishlist text[]
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_item jsonb;
  v_product_id text;
  v_color text;
  v_quantity integer;
  v_wishlist_product text;
begin
  if v_user_id is null then
    raise exception 'Sign in to sync shopping data.';
  end if;
  if coalesce(jsonb_typeof(p_cart), 'null') <> 'array' then
    raise exception 'Cart data must be an array.';
  end if;

  for v_item in select value from jsonb_array_elements(p_cart)
  loop
    if coalesce(jsonb_typeof(v_item -> 'product_id'), '') <> 'string'
      or (
        v_item ? 'color'
        and coalesce(jsonb_typeof(v_item -> 'color'), '') <> 'string'
      )
      or coalesce(v_item ->> 'quantity', '') !~ '^[1-9][0-9]*$' then
      raise exception 'Cart items must have a product, optional color, and positive quantity.';
    end if;
    v_product_id := v_item ->> 'product_id';
    v_color := coalesce(
      nullif(v_item ->> 'color', ''),
      (select p.colors[1] from public.products p where p.id = v_product_id),
      'Default'
    );
    v_quantity := (v_item ->> 'quantity')::integer;
    if v_quantity > 50 then
      raise exception 'A cart item cannot exceed 50 units.';
    end if;

    insert into public.user_cart_items (user_id, product_id, color, quantity)
    select v_user_id, v.product_id, v.color, v_quantity
    from public.product_variants v
    join public.products p on p.id = v.product_id and p.active
    where v.product_id = v_product_id and v.color = v_color and v.active
    on conflict (user_id, product_id, color) do update
      set quantity = least(50, public.user_cart_items.quantity + excluded.quantity),
          updated_at = now();
    if not found then
      raise exception 'A cart product or color is no longer available.';
    end if;
  end loop;

  foreach v_wishlist_product in array coalesce(p_wishlist, array[]::text[])
  loop
    if exists (
      select 1 from public.products p
      where p.id = v_wishlist_product and p.active
    ) then
      insert into public.user_wishlist (user_id, product_id)
      values (v_user_id, v_wishlist_product)
      on conflict (user_id, product_id) do nothing;
    end if;
  end loop;

  return jsonb_build_object(
    'cart', coalesce((
      select jsonb_agg(jsonb_build_object(
        'product_id', c.product_id, 'color', c.color, 'quantity', c.quantity
      ) order by c.product_id, c.color)
      from public.user_cart_items c where c.user_id = v_user_id
    ), '[]'::jsonb),
    'wishlist', coalesce((
      select jsonb_agg(w.product_id order by w.product_id)
      from public.user_wishlist w where w.user_id = v_user_id
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.save_shopping_data(
  p_cart jsonb,
  p_wishlist text[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_item jsonb;
  v_product_id text;
  v_color text;
  v_quantity integer;
  v_wishlist_product text;
begin
  if v_user_id is null then
    raise exception 'Sign in to sync shopping data.';
  end if;
  if coalesce(jsonb_typeof(p_cart), 'null') <> 'array' then
    raise exception 'Cart data must be an array.';
  end if;

  delete from public.user_cart_items where user_id = v_user_id;
  delete from public.user_wishlist where user_id = v_user_id;

  for v_item in select value from jsonb_array_elements(p_cart)
  loop
    if coalesce(jsonb_typeof(v_item -> 'product_id'), '') <> 'string'
      or (
        v_item ? 'color'
        and coalesce(jsonb_typeof(v_item -> 'color'), '') <> 'string'
      )
      or coalesce(v_item ->> 'quantity', '') !~ '^[1-9][0-9]*$' then
      raise exception 'Cart items must have a product, optional color, and positive quantity.';
    end if;
    v_product_id := v_item ->> 'product_id';
    v_color := coalesce(
      nullif(v_item ->> 'color', ''),
      (select p.colors[1] from public.products p where p.id = v_product_id),
      'Default'
    );
    v_quantity := (v_item ->> 'quantity')::integer;
    if v_quantity > 50 then
      raise exception 'A cart item cannot exceed 50 units.';
    end if;
    insert into public.user_cart_items (user_id, product_id, color, quantity)
    select v_user_id, v.product_id, v.color, v_quantity
    from public.product_variants v
    join public.products p on p.id = v.product_id and p.active
    where v.product_id = v_product_id and v.color = v_color and v.active;
    if not found then
      raise exception 'A cart product or color is no longer available.';
    end if;
  end loop;

  foreach v_wishlist_product in array coalesce(p_wishlist, array[]::text[])
  loop
    if exists (
      select 1 from public.products p
      where p.id = v_wishlist_product and p.active
    ) then
      insert into public.user_wishlist (user_id, product_id)
      values (v_user_id, v_wishlist_product)
      on conflict (user_id, product_id) do nothing;
    end if;
  end loop;
end;
$$;

create or replace function public.request_order_change(
  p_order_id uuid,
  p_request_type text,
  p_reason text
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_request_id uuid;
begin
  if v_user_id is null then
    raise exception 'Sign in to request an order change.';
  end if;
  if p_request_type not in ('cancellation', 'return')
    or char_length(trim(coalesce(p_reason, ''))) not between 1 and 2000 then
    raise exception 'Choose a valid request type and provide a short reason.';
  end if;

  insert into public.order_requests (order_id, user_id, request_type, reason)
  values (p_order_id, v_user_id, p_request_type, trim(p_reason))
  returning id into v_request_id;
  return v_request_id;
end;
$$;

create or replace function public.set_variant_inventory(
  p_product_id text,
  p_variants jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (coalesce(auth.jwt() -> 'app_metadata' -> 'roles', '[]'::jsonb) ? 'admin') then
    raise exception 'Only store administrators can update inventory.';
  end if;
  if coalesce(jsonb_typeof(p_variants), 'null') <> 'array' then
    raise exception 'Provide a nonnegative stock count for every active product color.';
  end if;
  if jsonb_array_length(p_variants) = 0
    or exists (
      select 1 from jsonb_array_elements(p_variants) as item
      where coalesce(jsonb_typeof(item -> 'color'), '') <> 'string'
        or coalesce(item ->> 'color', '') = ''
        or coalesce(item ->> 'stock_quantity', '') !~ '^(0|[1-9][0-9]*)$'
        or case
          when coalesce(item ->> 'stock_quantity', '') ~ '^(0|[1-9][0-9]*)$'
            then (item ->> 'stock_quantity')::numeric > 2147483647
          else false
        end
    )
    or (
      select count(*) from jsonb_array_elements(p_variants)
    ) <> (
      select count(*) from public.product_variants v
      where v.product_id = p_product_id and v.active
    )
    or (
      select count(distinct item ->> 'color')
      from jsonb_array_elements(p_variants) as item
    ) <> (
      select count(*) from jsonb_array_elements(p_variants)
    )
    or exists (
      select 1
      from jsonb_array_elements(p_variants) as item
      left join public.product_variants v
        on v.product_id = p_product_id
        and v.color = item ->> 'color'
        and v.active
      where v.product_id is null
    ) then
    raise exception 'Provide a nonnegative stock count for every active product color.';
  end if;

  update public.product_variants v
  set stock_quantity = (item ->> 'stock_quantity')::integer,
      updated_at = now()
  from jsonb_array_elements(p_variants) as item
  where v.product_id = p_product_id
    and v.color = item ->> 'color'
    and v.active;

  update public.products set stock_quantity = null where id = p_product_id;
end;
$$;

create or replace function public.save_user_address(
  p_address_id uuid,
  p_label text,
  p_address jsonb,
  p_is_default boolean
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_address_id uuid;
  v_is_default boolean;
  v_fields text[] := array[
    'fullName', 'email', 'phone', 'street', 'city', 'region', 'postalCode'
  ];
begin
  if v_user_id is null then
    raise exception 'Sign in to save delivery addresses.';
  end if;
  if jsonb_typeof(p_address) <> 'object'
    or exists (
      select 1 from unnest(v_fields) as required(field_name)
      where coalesce(trim(p_address ->> field_name), '') = ''
    )
    or lower(p_address ->> 'email')
      !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'Enter complete address details and a valid email.';
  end if;
  if char_length(trim(coalesce(p_label, ''))) not between 1 and 40 then
    raise exception 'Address labels must contain between 1 and 40 characters.';
  end if;
  if p_address_id is not null and not exists (
    select 1 from public.user_addresses a
    where a.id = p_address_id and a.user_id = v_user_id
  ) then
    raise exception 'The selected saved address was not found.';
  end if;

  v_is_default := coalesce(p_is_default, false) or not exists (
    select 1 from public.user_addresses a
    where a.user_id = v_user_id
      and a.is_default
      and (p_address_id is null or a.id <> p_address_id)
  );
  if v_is_default then
    update public.user_addresses
    set is_default = false
    where user_id = v_user_id and is_default;
  end if;

  if p_address_id is null then
    insert into public.user_addresses (
      user_id, label, full_name, email, phone, street, city, region, postal_code, is_default
    ) values (
      v_user_id, trim(p_label), trim(p_address ->> 'fullName'),
      lower(trim(p_address ->> 'email')), trim(p_address ->> 'phone'),
      trim(p_address ->> 'street'), trim(p_address ->> 'city'),
      trim(p_address ->> 'region'), trim(p_address ->> 'postalCode'), v_is_default
    )
    returning id into v_address_id;
  else
    update public.user_addresses
    set label = trim(p_label),
        full_name = trim(p_address ->> 'fullName'),
        email = lower(trim(p_address ->> 'email')),
        phone = trim(p_address ->> 'phone'),
        street = trim(p_address ->> 'street'),
        city = trim(p_address ->> 'city'),
        region = trim(p_address ->> 'region'),
        postal_code = trim(p_address ->> 'postalCode'),
        is_default = v_is_default,
        updated_at = now()
    where id = p_address_id and user_id = v_user_id
    returning id into v_address_id;
  end if;
  return v_address_id;
end;
$$;

create or replace function public.delete_user_address(p_address_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_was_default boolean;
  v_next_address uuid;
begin
  if v_user_id is null then
    raise exception 'Sign in to manage delivery addresses.';
  end if;
  delete from public.user_addresses
  where id = p_address_id and user_id = v_user_id
  returning is_default into v_was_default;
  if not found then
    raise exception 'The saved address was not found.';
  end if;
  if v_was_default then
    select id into v_next_address
    from public.user_addresses
    where user_id = v_user_id
    order by created_at, id
    limit 1;
    if v_next_address is not null then
      update public.user_addresses set is_default = true
      where id = v_next_address and user_id = v_user_id;
    end if;
  end if;
end;
$$;

create or replace function public.review_order_request(
  p_request_id uuid,
  p_decision text,
  p_admin_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request public.order_requests%rowtype;
begin
  if not (coalesce(auth.jwt() -> 'app_metadata' -> 'roles', '[]'::jsonb) ? 'admin') then
    raise exception 'Only store administrators can review order requests.';
  end if;
  if p_decision not in ('approved', 'rejected') then
    raise exception 'Choose an approval or rejection decision.';
  end if;

  select * into v_request
  from public.order_requests
  where id = p_request_id
  for update;
  if not found then
    raise exception 'Order request was not found.';
  end if;
  if v_request.status <> 'pending' then
    raise exception 'This order request has already been reviewed.';
  end if;

  if v_request.request_type = 'cancellation' and p_decision = 'approved' then
    update public.orders
    set status = 'cancelled'
    where id = v_request.order_id and status in ('confirmed', 'processing');
    if not found then
      raise exception 'This order can no longer be cancelled.';
    end if;

  end if;

  update public.order_requests
  set status = p_decision,
      admin_note = nullif(trim(coalesce(p_admin_note, '')), ''),
      updated_at = now()
  where id = p_request_id;
end;
$$;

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
    raise exception 'Your cart must contain at least one item.';
  end if;
  if jsonb_array_length(p_items) = 0 then
    raise exception 'Your cart must contain at least one item.';
  end if;
  if jsonb_typeof(p_shipping_address) <> 'object'
    or exists (
      select 1 from unnest(v_address_fields) as required(field_name)
      where coalesce(trim(p_shipping_address ->> field_name), '') = ''
    )
    or lower(p_shipping_address ->> 'email')
      !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'A complete delivery address with a valid email is required.';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_items) as item
    where coalesce(jsonb_typeof(item -> 'product_id'), '') <> 'string'
      or coalesce(item ->> 'product_id', '') = ''
      or coalesce(item ->> 'quantity', '') !~ '^[1-9][0-9]*$'
      or case
        when coalesce(item ->> 'quantity', '') ~ '^[1-9][0-9]*$'
          then (item ->> 'quantity')::numeric > 50
        else false
      end
      or (
        item ? 'color'
        and coalesce(jsonb_typeof(item -> 'color'), '') <> 'string'
      )
  ) then
    raise exception 'Cart items must have product IDs, colors, and positive whole-number quantities.';
  end if;
  if exists (
    select 1
    from (
      select item ->> 'product_id' as product_id,
        coalesce(
          nullif(item ->> 'color', ''),
          (select p.colors[1] from public.products p where p.id = item ->> 'product_id'),
          'Default'
        ) as color,
        sum((item ->> 'quantity')::integer) as quantity
      from jsonb_array_elements(p_items) as item
      group by item ->> 'product_id',
        coalesce(
          nullif(item ->> 'color', ''),
          (select p.colors[1] from public.products p where p.id = item ->> 'product_id'),
          'Default'
        )
    ) requested
    left join public.products p on p.id = requested.product_id and p.active
    left join public.product_variants v
      on v.product_id = requested.product_id and v.color = requested.color and v.active
    where p.id is null or v.product_id is null or requested.quantity > 50
  ) then
    raise exception 'One or more products or selected colors are unavailable, or exceed the 50-unit limit.';
  end if;

  perform p.id
  from public.products p
  join (
    select distinct item ->> 'product_id' as product_id
    from jsonb_array_elements(p_items) as item
  ) requested on requested.product_id = p.id
  order by p.id
  for update of p;

  perform v.product_id
  from public.product_variants v
  join (
    select distinct item ->> 'product_id' as product_id,
      coalesce(
        nullif(item ->> 'color', ''),
        (select p.colors[1] from public.products p where p.id = item ->> 'product_id'),
        'Default'
      ) as color
    from jsonb_array_elements(p_items) as item
  ) requested on requested.product_id = v.product_id and requested.color = v.color
  order by v.product_id, v.color
  for update of v;

  if exists (
    select 1
    from (
      select item ->> 'product_id' as product_id,
        coalesce(
          nullif(item ->> 'color', ''),
          (select p.colors[1] from public.products p where p.id = item ->> 'product_id'),
          'Default'
        ) as color,
        sum((item ->> 'quantity')::integer)::integer as quantity
      from jsonb_array_elements(p_items) as item
      group by item ->> 'product_id',
        coalesce(
          nullif(item ->> 'color', ''),
          (select p.colors[1] from public.products p where p.id = item ->> 'product_id'),
          'Default'
        )
    ) requested
    join public.products p on p.id = requested.product_id
    join public.product_variants v
      on v.product_id = requested.product_id and v.color = requested.color
    where v.stock_quantity is not null and requested.quantity > v.stock_quantity
  ) or exists (
    select 1
    from (
      select item ->> 'product_id' as product_id,
        sum((item ->> 'quantity')::integer)::integer as quantity
      from jsonb_array_elements(p_items) as item
      group by item ->> 'product_id'
    ) requested
    join public.products p on p.id = requested.product_id and p.stock_quantity is not null
    where requested.quantity > p.stock_quantity
      and not exists (
        select 1 from public.product_variants v
        where v.product_id = requested.product_id and v.active
          and v.stock_quantity is not null
      )
  ) then
    raise exception 'One or more selected colors do not have enough stock.';
  end if;

  select sum(p.price * requested.quantity)
  into v_subtotal
  from (
    select item ->> 'product_id' as product_id,
      sum((item ->> 'quantity')::integer)::integer as quantity
    from jsonb_array_elements(p_items) as item
    group by item ->> 'product_id'
  ) requested
  join public.products p on p.id = requested.product_id and p.active;

  insert into public.orders (id, user_id, subtotal, shipping_address)
  values (v_order_id, v_user_id, v_subtotal, p_shipping_address);

  insert into public.order_items
    (order_id, product_id, product_name, product_color, unit_price, quantity)
  select v_order_id, p.id, p.name, requested.color, p.price, requested.quantity
  from (
    select item ->> 'product_id' as product_id,
      coalesce(
        nullif(item ->> 'color', ''),
        (select p2.colors[1] from public.products p2 where p2.id = item ->> 'product_id'),
        'Default'
      ) as color,
      sum((item ->> 'quantity')::integer)::integer as quantity
    from jsonb_array_elements(p_items) as item
    group by item ->> 'product_id',
      coalesce(
        nullif(item ->> 'color', ''),
        (select p2.colors[1] from public.products p2 where p2.id = item ->> 'product_id'),
        'Default'
      )
  ) requested
  join public.products p on p.id = requested.product_id and p.active;

  update public.product_variants v
  set stock_quantity = v.stock_quantity - requested.quantity,
      updated_at = now()
  from (
    select item ->> 'product_id' as product_id,
      coalesce(
        nullif(item ->> 'color', ''),
        (select p.colors[1] from public.products p where p.id = item ->> 'product_id'),
        'Default'
      ) as color,
      sum((item ->> 'quantity')::integer)::integer as quantity
    from jsonb_array_elements(p_items) as item
    group by item ->> 'product_id',
      coalesce(
        nullif(item ->> 'color', ''),
        (select p.colors[1] from public.products p where p.id = item ->> 'product_id'),
        'Default'
      )
  ) requested
  where v.product_id = requested.product_id
    and v.color = requested.color and v.stock_quantity is not null;

  update public.products p
  set stock_quantity = p.stock_quantity - requested.quantity
  from (
    select item ->> 'product_id' as product_id,
      sum((item ->> 'quantity')::integer)::integer as quantity
    from jsonb_array_elements(p_items) as item
    join public.product_variants v
      on v.product_id = item ->> 'product_id'
      and v.color = coalesce(
        nullif(item ->> 'color', ''),
        (select p2.colors[1] from public.products p2 where p2.id = item ->> 'product_id'),
        'Default'
      )
    where v.stock_quantity is null
    group by item ->> 'product_id'
  ) requested
  where p.id = requested.product_id and p.stock_quantity is not null
    and not exists (
      select 1 from public.product_variants v
      where v.product_id = p.id and v.active and v.stock_quantity is not null
    );

  return v_order_id;
end;
$$;

create or replace function public.search_products(
  p_query text default '',
  p_category text default null,
  p_max_price numeric default null,
  p_only_in_stock boolean default false,
  p_sort text default 'featured',
  p_offset integer default 0,
  p_limit integer default 24
)
returns table (
  id text,
  name text,
  category text,
  price numeric,
  badge text,
  image text,
  images text[],
  description text,
  materials text,
  colors text[],
  maker text,
  origin text,
  care text,
  dimensions text,
  impact_claim text,
  impact_evidence_url text,
  delivery_summary text,
  returns_summary text,
  stock_quantity integer,
  active boolean,
  created_at timestamptz,
  average_rating numeric,
  review_count bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    p.id,
    p.name,
    p.category,
    p.price,
    p.badge,
    p.image,
    p.images,
    p.description,
    p.materials,
    p.colors,
    p.maker,
    p.origin,
    p.care,
    p.dimensions,
    p.impact_claim,
    p.impact_evidence_url,
    p.delivery_summary,
    p.returns_summary,
    case
      when variants.variant_count > 0 and variants.all_stock_known
        then variants.total_stock
      else p.stock_quantity
    end as stock_quantity,
    p.active,
    p.created_at,
    coalesce(avg(r.rating), 0)::numeric as average_rating,
    count(r.id) as review_count
  from public.products p
  left join public.reviews r on r.product_id = p.id
  left join lateral (
    select
      count(*) as variant_count,
      bool_and(v.stock_quantity is not null) as all_stock_known,
      sum(v.stock_quantity)::integer as total_stock,
      bool_or(v.stock_quantity > 0) as any_variant_in_stock
    from public.product_variants v
    where v.product_id = p.id and v.active
  ) variants on true
  where p.active
    and (p_category is null or p.category = p_category)
    and (p_max_price is null or p.price <= p_max_price)
    and (
      not p_only_in_stock
      or coalesce(variants.any_variant_in_stock, p.stock_quantity > 0, false)
    )
    and (
      coalesce(trim(p_query), '') = ''
      or p.name ilike (
        '%' ||
        replace(
          replace(
            replace(coalesce(p_query, ''), E'\\', E'\\\\'),
            '%', E'\\%'
          ),
          '_', E'\\_'
        ) ||
        '%'
      ) escape E'\\'
      or p.category ilike (
        '%' ||
        replace(
          replace(
            replace(coalesce(p_query, ''), E'\\', E'\\\\'),
            '%', E'\\%'
          ),
          '_', E'\\_'
        ) ||
        '%'
      ) escape E'\\'
      or p.description ilike (
        '%' ||
        replace(
          replace(
            replace(coalesce(p_query, ''), E'\\', E'\\\\'),
            '%', E'\\%'
          ),
          '_', E'\\_'
        ) ||
        '%'
      ) escape E'\\'
    )
  group by p.id, variants.variant_count, variants.all_stock_known,
    variants.total_stock, variants.any_variant_in_stock
  order by
    case when p_sort = 'price-low' then p.price end asc,
    case when p_sort = 'price-high' then p.price end desc,
    p.name asc
  limit least(greatest(coalesce(p_limit, 24), 1), 49)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

revoke all on function public.merge_shopping_data(jsonb, text[]) from public, anon;
grant execute on function public.merge_shopping_data(jsonb, text[]) to authenticated;
revoke all on function public.save_shopping_data(jsonb, text[]) from public, anon;
grant execute on function public.save_shopping_data(jsonb, text[]) to authenticated;
revoke all on function public.request_order_change(uuid, text, text) from public, anon;
grant execute on function public.request_order_change(uuid, text, text) to authenticated;
revoke all on function public.set_variant_inventory(text, jsonb) from public, anon;
grant execute on function public.set_variant_inventory(text, jsonb) to authenticated;
revoke all on function public.save_user_address(uuid, text, jsonb, boolean) from public, anon;
grant execute on function public.save_user_address(uuid, text, jsonb, boolean) to authenticated;
revoke all on function public.delete_user_address(uuid) from public, anon;
grant execute on function public.delete_user_address(uuid) to authenticated;
revoke all on function public.review_order_request(uuid, text, text) from public, anon;
grant execute on function public.review_order_request(uuid, text, text) to authenticated;
revoke all on function public.search_products(text, text, numeric, boolean, text, integer, integer)
  from public;
grant execute on function public.search_products(text, text, numeric, boolean, text, integer, integer)
  to anon, authenticated;
revoke all on function public.place_order(jsonb, jsonb) from public, anon;
grant execute on function public.place_order(jsonb, jsonb) to authenticated;
