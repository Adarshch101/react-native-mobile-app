alter table public.products
  add column if not exists images text[] not null default '{}';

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
    p.stock_quantity,
    p.active,
    p.created_at,
    coalesce(avg(r.rating), 0)::numeric as average_rating,
    count(r.id) as review_count
  from public.products p
  left join public.reviews r on r.product_id = p.id
  where p.active
    and (p_category is null or p.category = p_category)
    and (p_max_price is null or p.price <= p_max_price)
    and (
      not p_only_in_stock
      or (p.stock_quantity is not null and p.stock_quantity > 0)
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
  group by p.id
  order by
    case when p_sort = 'price-low' then p.price end asc,
    case when p_sort = 'price-high' then p.price end desc,
    p.name asc
  limit least(greatest(coalesce(p_limit, 24), 1), 49)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

create or replace function public.list_product_categories()
returns text[]
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(array_agg(category order by category), '{}'::text[])
  from (
    select distinct p.category
    from public.products p
    where p.active
  ) categories;
$$;

grant execute on function public.search_products(text, text, numeric, boolean, text, integer, integer)
  to anon, authenticated;
grant execute on function public.list_product_categories()
  to anon, authenticated;
