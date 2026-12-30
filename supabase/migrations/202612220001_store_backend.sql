create table public.products (
  id text primary key,
  name text not null,
  category text not null,
  price numeric(10, 2) not null check (price >= 0),
  badge text,
  image text not null,
  description text not null,
  materials text not null,
  colors text[] not null default '{}',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  phone text,
  street text,
  city text,
  region text,
  postal_code text,
  updated_at timestamptz not null default now()
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'confirmed'
    check (status in ('confirmed', 'processing', 'shipped', 'delivered', 'cancelled')),
  subtotal numeric(10, 2) not null check (subtotal >= 0),
  shipping_address jsonb not null,
  created_at timestamptz not null default now()
);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  product_id text not null references public.products (id),
  product_name text not null,
  unit_price numeric(10, 2) not null check (unit_price >= 0),
  quantity integer not null check (quantity > 0)
);

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  product_id text not null references public.products (id) on delete cascade,
  rating integer not null check (rating between 1 and 5),
  comment text not null check (char_length(trim(comment)) between 1 and 2000),
  author_name text not null default 'Customer',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, product_id)
);

create index orders_user_created_idx on public.orders (user_id, created_at desc);
create index order_items_order_idx on public.order_items (order_id);
create index reviews_product_created_idx on public.reviews (product_id, created_at desc);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

insert into public.profiles (id, full_name)
select id, nullif(trim(raw_user_meta_data ->> 'full_name'), '')
from auth.users
on conflict (id) do nothing;

create or replace function public.set_profile_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_updated_at
  before update on public.profiles
  for each row execute procedure public.set_profile_updated_at();

create or replace function public.set_review_metadata()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.author_name := coalesce(
    nullif(trim((select p.full_name from public.profiles p where p.id = new.user_id)), ''),
    'Customer'
  );
  new.updated_at := now();
  return new;
end;
$$;

create trigger reviews_set_metadata
  before insert or update on public.reviews
  for each row execute procedure public.set_review_metadata();

alter table public.products enable row level security;
alter table public.profiles enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.reviews enable row level security;

create policy "Active products are readable"
  on public.products for select
  using (active);

create policy "Admins manage products"
  on public.products for all
  to authenticated
  using (
    coalesce(auth.jwt() -> 'app_metadata' -> 'roles', '[]'::jsonb) ? 'admin'
  )
  with check (
    coalesce(auth.jwt() -> 'app_metadata' -> 'roles', '[]'::jsonb) ? 'admin'
  );

create policy "Users read their own profile"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id);

create policy "Users create their own profile"
  on public.profiles for insert
  to authenticated
  with check ((select auth.uid()) = id);

create policy "Users update their own profile"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create policy "Users read their own orders"
  on public.orders for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Admins read all orders"
  on public.orders for select
  to authenticated
  using (
    coalesce(auth.jwt() -> 'app_metadata' -> 'roles', '[]'::jsonb) ? 'admin'
  );

create policy "Admins update order status"
  on public.orders for update
  to authenticated
  using (
    coalesce(auth.jwt() -> 'app_metadata' -> 'roles', '[]'::jsonb) ? 'admin'
  )
  with check (
    coalesce(auth.jwt() -> 'app_metadata' -> 'roles', '[]'::jsonb) ? 'admin'
  );

create policy "Users read items from their own orders"
  on public.order_items for select
  to authenticated
  using (
    exists (
      select 1
      from public.orders o
      where o.id = order_id
        and o.user_id = (select auth.uid())
    )
  );

create policy "Admins read all order items"
  on public.order_items for select
  to authenticated
  using (
    coalesce(auth.jwt() -> 'app_metadata' -> 'roles', '[]'::jsonb) ? 'admin'
  );

create policy "Reviews are publicly readable"
  on public.reviews for select
  using (true);

create policy "Verified buyers can review a product"
  on public.reviews for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.order_items oi
      join public.orders o on o.id = oi.order_id
      where oi.product_id = reviews.product_id
        and o.user_id = (select auth.uid())
        and o.status <> 'cancelled'
    )
  );

create policy "Users update their own reviews"
  on public.reviews for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Users delete their own reviews"
  on public.reviews for delete
  to authenticated
  using (user_id = (select auth.uid()));

create policy "Admins moderate reviews"
  on public.reviews for delete
  to authenticated
  using (
    coalesce(auth.jwt() -> 'app_metadata' -> 'roles', '[]'::jsonb) ? 'admin'
  );

grant select, insert, update, delete on public.products to authenticated;
grant select on public.products to anon;
grant select, insert, update on public.profiles to authenticated;
grant select, update on public.orders to authenticated;
grant select on public.order_items to authenticated;
grant select on public.reviews to anon, authenticated;
grant insert (product_id, rating, comment) on public.reviews to authenticated;
grant delete on public.reviews to authenticated;
grant update (rating, comment) on public.reviews to authenticated;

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

  return v_order_id;
end;
$$;

revoke all on function public.place_order(jsonb, jsonb) from public, anon;
grant execute on function public.place_order(jsonb, jsonb) to authenticated;

insert into public.products
  (id, name, category, price, badge, image, description, materials, colors)
values
  ('everyday-tote', 'The Everyday Tote', 'Bags', 48, 'Bestseller',
    'https://images.unsplash.com/photo-1590874103328-eac38a683ce7?auto=format&fit=crop&w=900&q=85',
    'Your everything bag, made for market mornings, long weekends, and all the little in-betweens.',
    'Recycled cotton canvas, responsibly made', array['Natural', 'Olive', 'Terracotta']),
  ('form-ceramic-set', 'Form Ceramic Set', 'Home', 64, 'New',
    'https://images.unsplash.com/photo-1490312278390-ab64016e0aa9?auto=format&fit=crop&w=900&q=85',
    'A hand-finished set that makes even a regular Tuesday dinner feel like an occasion.',
    'Hand-finished stoneware, food-safe glaze', array['Chalk', 'Moss', 'Sand']),
  ('sunday-knit-throw', 'Sunday Knit Throw', 'Home', 86, null,
    'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=900&q=85',
    'A soft, breathable throw for slow mornings, open windows, and one-more-chapter evenings.',
    '100% organic cotton, low-impact dyes', array['Oat', 'Sage', 'Clay']),
  ('solstice-glass-bottle', 'Solstice Glass Bottle', 'Everyday', 32, null,
    'https://images.unsplash.com/photo-1602143407151-7111542de6e8?auto=format&fit=crop&w=900&q=85',
    'Keep a little refreshment close by with a sturdy reusable bottle that feels good to hold.',
    'Recycled glass, stainless steel lid', array['Clear', 'Amber', 'Sea']),
  ('clay-catchall', 'The Little Catchall', 'Home', 28, 'Small batch',
    'https://images.unsplash.com/photo-1578749556568-bc2c40e68b61?auto=format&fit=crop&w=900&q=85',
    'A small landing spot for keys, rings, and all the little things that need a home.',
    'Hand-shaped stoneware', array['Cream', 'Rust', 'Moss']),
  ('weekend-pouch', 'Weekend Pouch', 'Bags', 36, null,
    'https://images.unsplash.com/photo-1606760227091-3dd870d97f1d?auto=format&fit=crop&w=900&q=85',
    'A thoughtfully sized zip pouch for the small essentials you like to keep together.',
    'Recycled cotton, nickel-free hardware', array['Natural', 'Olive', 'Ink']),
  ('daily-journal', 'A Good Day Journal', 'Everyday', 24, null,
    'https://images.unsplash.com/photo-1531346878377-a5be20888e57?auto=format&fit=crop&w=900&q=85',
    'An easy, open-page journal for plans, lists, and the thoughts worth keeping.',
    'Recycled paper, linen-texture cover', array['Butter', 'Forest', 'Terracotta']),
  ('soft-light-candle', 'Soft Light Candle', 'Home', 38, 'Bestseller',
    'https://images.unsplash.com/photo-1603006905003-be475563bc59?auto=format&fit=crop&w=900&q=85',
    'A gentle, plant-based candle with notes of cedar, warm fig, and a little quiet.',
    'Coconut-soy wax, cotton wick, reusable vessel', array['Cedar & Fig', 'Citrus Leaf', 'Quiet Morning'])
on conflict (id) do nothing;
