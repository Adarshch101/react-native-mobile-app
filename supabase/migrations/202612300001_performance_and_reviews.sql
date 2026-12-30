-- Performance indexes, pre-aggregated ratings, purchased-product RPC,
-- and richer reviews (photos + helpful votes).

-- 1. Pre-aggregated review stats on products for fast search/sort
alter table public.products
  add column if not exists average_rating numeric(3, 2) not null default 0,
  add column if not exists review_count integer not null default 0,
  add column if not exists search_vector tsvector generated always as (
    setweight(to_tsvector('english', coalesce(name, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(category, '')), 'B') ||
    setweight(to_tsvector('english', coalesce(description, '')), 'C')
  ) stored;

create index if not exists products_search_vector_idx
  on public.products using gin (search_vector);
create index if not exists products_active_category_price_idx
  on public.products (category, price) where active;
create index if not exists products_active_rating_idx
  on public.products (average_rating desc, review_count desc) where active;

-- Backfill existing review aggregates
update public.products p
set
  average_rating = stats.avg_rating,
  review_count = stats.cnt
from (
  select
    p2.id,
    coalesce(round(avg(r.rating)::numeric, 2), 0)::numeric(3, 2) as avg_rating,
    count(r.id)::integer as cnt
  from public.products p2
  left join public.reviews r on r.product_id = p2.id
  group by p2.id
) stats
where p.id = stats.id;

create or replace function public.refresh_product_review_stats()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_product_id text;
begin
  v_product_id := case when tg_op = 'DELETE' then old.product_id else new.product_id end;
  update public.products p
  set
    average_rating = coalesce((
      select round(avg(r.rating)::numeric, 2)::numeric(3, 2)
      from public.reviews r where r.product_id = v_product_id
    ), 0),
    review_count = (
      select count(*)::integer
      from public.reviews r where r.product_id = v_product_id
    )
  where p.id = v_product_id;

  if tg_op = 'UPDATE' and old.product_id is distinct from new.product_id then
    update public.products p
    set
      average_rating = coalesce((
        select round(avg(r.rating)::numeric, 2)::numeric(3, 2)
        from public.reviews r where r.product_id = old.product_id
      ), 0),
      review_count = (
        select count(*)::integer
        from public.reviews r where r.product_id = old.product_id
      )
    where p.id = old.product_id;
  end if;

  return coalesce(new, old);
end;
$$;

drop trigger if exists reviews_refresh_product_stats on public.reviews;
create trigger reviews_refresh_product_stats
  after insert or update of rating, product_id or delete on public.reviews
  for each row execute function public.refresh_product_review_stats();

-- 2. Optimized search_products RPC (keeps exact signature & return shape)
create or replace function public.search_products(
  p_query text default '',
  p_category text default null,
  p_max_price numeric default null,
  p_only_in_stock boolean default false,
  p_min_rating numeric default null,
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
  with params as (
    select
      trim(coalesce(p_query, '')) as q,
      websearch_to_tsquery('english', trim(coalesce(p_query, ''))) as tsq,
      '%' || replace(
        replace(
          replace(trim(coalesce(p_query, '')), E'\\', E'\\\\'),
          '%', E'\\%'
        ),
        '_', E'\\_'
      ) || '%' as like_pattern
  )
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
    p.average_rating::numeric as average_rating,
    p.review_count::bigint as review_count
  from public.products p
  cross join params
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
      p_min_rating is null
      or p.average_rating >= least(greatest(p_min_rating, 0), 5)
    )
    and (
      not p_only_in_stock
      or coalesce(variants.any_variant_in_stock, p.stock_quantity > 0, false)
    )
    and (
      params.q = ''
      or p.search_vector @@ params.tsq
      or p.name ilike params.like_pattern escape E'\\'
      or p.category ilike params.like_pattern escape E'\\'
    )
  order by
    case when p_sort = 'price-low' then p.price end asc,
    case when p_sort = 'price-high' then p.price end desc,
    case when p_sort = 'rating-high' then p.average_rating end desc,
    case when p_sort = 'rating-high' then p.review_count end desc,
    case when params.q <> '' then ts_rank(p.search_vector, params.tsq) end desc,
    p.name asc
  limit least(greatest(coalesce(p_limit, 24), 1), 49)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

revoke all on function public.search_products(text, text, numeric, boolean, numeric, text, integer, integer)
  from public;
grant execute on function public.search_products(text, text, numeric, boolean, numeric, text, integer, integer)
  to anon, authenticated;

-- 3. Lightweight RPC for home-screen recommendations (avoids full listOrders)
create or replace function public.list_purchased_product_ids()
returns text[]
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(array_agg(distinct oi.product_id), '{}'::text[])
  from public.order_items oi
  join public.orders o on o.id = oi.order_id
  where o.user_id = (select auth.uid())
    and o.status <> 'cancelled';
$$;

revoke all on function public.list_purchased_product_ids() from public, anon;
grant execute on function public.list_purchased_product_ids() to authenticated;

-- 4. Richer reviews: photos + helpful votes
alter table public.reviews
  add column if not exists photos text[] not null default '{}',
  add column if not exists helpful_count integer not null default 0;

alter table public.reviews
  drop constraint if exists reviews_photos_limit_check;
alter table public.reviews
  add constraint reviews_photos_limit_check check (cardinality(photos) <= 4);

grant insert (product_id, rating, comment, photos) on public.reviews to authenticated;
grant update (rating, comment, photos) on public.reviews to authenticated;

create table if not exists public.review_helpful_votes (
  review_id uuid not null references public.reviews (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (review_id, user_id)
);

create index if not exists review_helpful_votes_user_idx
  on public.review_helpful_votes (user_id);

alter table public.review_helpful_votes enable row level security;

drop policy if exists "Users read their own helpful votes" on public.review_helpful_votes;
create policy "Users read their own helpful votes"
  on public.review_helpful_votes for select
  to authenticated
  using ((select auth.uid()) = user_id);

grant select on public.review_helpful_votes to authenticated;

create or replace function public.refresh_review_helpful_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_review_id uuid;
begin
  v_review_id := case when tg_op = 'DELETE' then old.review_id else new.review_id end;
  update public.reviews r
  set helpful_count = (
    select count(*)::integer
    from public.review_helpful_votes v
    where v.review_id = v_review_id
  )
  where r.id = v_review_id;
  return coalesce(new, old);
end;
$$;

drop trigger if exists review_helpful_votes_refresh_count on public.review_helpful_votes;
create trigger review_helpful_votes_refresh_count
  after insert or delete on public.review_helpful_votes
  for each row execute function public.refresh_review_helpful_count();

create or replace function public.toggle_review_helpful(p_review_id uuid)
returns table (voted boolean, helpful_count integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_voted boolean;
  v_count integer;
begin
  if v_user_id is null then
    raise exception 'Sign in to mark reviews as helpful.';
  end if;
  if not exists (select 1 from public.reviews where id = p_review_id) then
    raise exception 'Review was not found.';
  end if;

  delete from public.review_helpful_votes
  where review_id = p_review_id and user_id = v_user_id;
  if found then
    v_voted := false;
  else
    insert into public.review_helpful_votes (review_id, user_id)
    values (p_review_id, v_user_id);
    v_voted := true;
  end if;

  select r.helpful_count into v_count
  from public.reviews r
  where r.id = p_review_id;

  return query select v_voted, coalesce(v_count, 0);
end;
$$;

revoke all on function public.toggle_review_helpful(uuid) from public, anon;
grant execute on function public.toggle_review_helpful(uuid) to authenticated;

-- Optional Supabase Storage bucket for review photos
insert into storage.buckets (id, name, public)
values ('review-photos', 'review-photos', true)
on conflict (id) do nothing;

drop policy if exists "Public can view review photos" on storage.objects;
create policy "Public can view review photos"
  on storage.objects for select
  using (bucket_id = 'review-photos');

drop policy if exists "Authenticated users upload their own review photos" on storage.objects;
create policy "Authenticated users upload their own review photos"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'review-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Users delete their own review photos" on storage.objects;
create policy "Users delete their own review photos"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'review-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
