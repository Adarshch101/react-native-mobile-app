-- Populate missing stock counts (between 3 and 15 inclusive) for every active product.
-- Variant-tracked products store stock per color in product_variants and keep
-- products.stock_quantity NULL to match set_product_variant_inventory().

-- 1. Ensure every active product has product_variants rows for its colors.
insert into public.product_variants (product_id, color)
select p.id, variant.color
from public.products p
cross join lateral unnest(
  case when cardinality(p.colors) = 0 then array['Default']::text[] else p.colors end
) as variant(color)
where p.active
on conflict (product_id, color) do nothing;

-- 2. Assign random stock between 3 and 15 to active variants missing stock info.
update public.product_variants v
set
  stock_quantity = 3 + floor(random() * 13)::integer,
  updated_at = now()
from public.products p
where p.id = v.product_id
  and p.active
  and v.active
  and v.stock_quantity is null;

-- 3. Keep products.stock_quantity NULL for variant-tracked products so stock
--    checks, deductions, and cancellations never double-count.
update public.products p
set stock_quantity = null
where p.active
  and p.stock_quantity is not null
  and exists (
    select 1
    from public.product_variants v
    where v.product_id = p.id
      and v.active
      and v.stock_quantity is not null
  )
  and not exists (
    select 1
    from public.product_variants v
    where v.product_id = p.id
      and v.active
      and v.stock_quantity is null
  );
