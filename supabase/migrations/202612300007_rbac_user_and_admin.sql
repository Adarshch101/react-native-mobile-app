-- Role-Based Access Control (RBAC) for 2 roles: 'user' and 'admin'.
-- Source of truth: auth.users.raw_app_meta_data -> 'roles' (exposed in JWT app_metadata.roles).
-- Users CANNOT modify app_metadata, so role escalation from client code is impossible.

-- 1. Canonical role helpers
create or replace function public.is_admin()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(auth.jwt() -> 'app_metadata' -> 'roles', '[]'::jsonb) ? 'admin';
$$;

create or replace function public.current_user_role()
returns text
language sql
stable
security invoker
set search_path = ''
as $$
  select case when public.is_admin() then 'admin' else 'user' end;
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

revoke all on function public.current_user_role() from public;
grant execute on function public.current_user_role() to authenticated;

-- 2. Fix missing write grants for admins on product_variants
--    (RLS policy "Admins manage product variants" already restricts writes to admin only.)
grant insert, update, delete on public.product_variants to authenticated;

-- 3. Missing admin read/moderation policies for the upcoming Admin Dashboard
drop policy if exists "Admins read all profiles" on public.profiles;
create policy "Admins read all profiles"
  on public.profiles for select
  to authenticated
  using (public.is_admin());

drop policy if exists "Admins read all addresses" on public.user_addresses;
create policy "Admins read all addresses"
  on public.user_addresses for select
  to authenticated
  using (public.is_admin());

drop policy if exists "Admins read all loyalty accounts" on public.loyalty_accounts;
create policy "Admins read all loyalty accounts"
  on public.loyalty_accounts for select
  to authenticated
  using (public.is_admin());

drop policy if exists "Admins read all loyalty ledger entries" on public.loyalty_points_ledger;
create policy "Admins read all loyalty ledger entries"
  on public.loyalty_points_ledger for select
  to authenticated
  using (public.is_admin());

drop policy if exists "Admins read all product alerts" on public.product_alerts;
create policy "Admins read all product alerts"
  on public.product_alerts for select
  to authenticated
  using (public.is_admin());

drop policy if exists "Admins delete any review photo" on storage.objects;
create policy "Admins delete any review photo"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'review-photos'
    and public.is_admin()
  );

-- 4. Paginated admin-only RPC: list users with role & order count
create or replace function public.admin_list_users(
  p_search text default '',
  p_role text default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns table (
  id uuid,
  email text,
  full_name text,
  role text,
  created_at timestamptz,
  order_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_search text := '%' || trim(coalesce(p_search, '')) || '%';
  v_role text := nullif(lower(trim(coalesce(p_role, ''))), '');
begin
  if not public.is_admin() then
    raise exception 'Only store administrators can list users.';
  end if;
  if v_role is not null and v_role not in ('user', 'admin') then
    raise exception 'Role filter must be either user or admin.';
  end if;

  return query
  select
    u.id,
    u.email::text,
    coalesce(p.full_name, '')::text as full_name,
    case
      when coalesce(u.raw_app_meta_data -> 'roles', '[]'::jsonb) ? 'admin' then 'admin'
      else 'user'
    end as role,
    u.created_at,
    count(o.id)::bigint as order_count
  from auth.users u
  left join public.profiles p on p.id = u.id
  left join public.orders o on o.user_id = u.id
  where (
    trim(coalesce(p_search, '')) = ''
    or u.email ilike v_search
    or coalesce(p.full_name, '') ilike v_search
  )
  and (
    v_role is null
    or (
      case
        when coalesce(u.raw_app_meta_data -> 'roles', '[]'::jsonb) ? 'admin' then 'admin'
        else 'user'
      end
    ) = v_role
  )
  group by u.id, u.email, p.full_name, u.raw_app_meta_data, u.created_at
  order by u.created_at desc
  limit least(greatest(coalesce(p_limit, 25), 1), 100)
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

revoke all on function public.admin_list_users(text, text, integer, integer) from public, anon;
grant execute on function public.admin_list_users(text, text, integer, integer) to authenticated;

-- 5. Admin-only RPC: assign 'user' or 'admin' role (prevents self-demotion)
create or replace function public.admin_set_user_role(
  p_user_id uuid,
  p_role text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text := lower(trim(coalesce(p_role, '')));
begin
  if not public.is_admin() then
    raise exception 'Only store administrators can change user roles.';
  end if;
  if v_role not in ('user', 'admin') then
    raise exception 'Role must be either user or admin.';
  end if;
  if p_user_id = auth.uid() and v_role <> 'admin' then
    raise exception 'You cannot remove your own admin role.';
  end if;

  update auth.users
  set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) ||
    jsonb_build_object('roles', jsonb_build_array(v_role))
  where id = p_user_id;

  if not found then
    raise exception 'User not found.';
  end if;

  return v_role;
end;
$$;

revoke all on function public.admin_set_user_role(uuid, text) from public, anon;
grant execute on function public.admin_set_user_role(uuid, text) to authenticated;

-- 6. Admin-only RPC: send an in-app notification without opening direct INSERT to users
create or replace function public.admin_send_notification(
  p_user_id uuid,
  p_title text,
  p_body text,
  p_kind text default 'system',
  p_related_path text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Only store administrators can send notifications.';
  end if;
  if p_kind not in ('order', 'promo', 'alert', 'loyalty', 'system') then
    raise exception 'Invalid notification kind.';
  end if;
  if trim(coalesce(p_title, '')) = '' or trim(coalesce(p_body, '')) = '' then
    raise exception 'Notification title and body are required.';
  end if;

  insert into public.user_notifications (user_id, title, body, kind, related_path)
  values (p_user_id, trim(p_title), trim(p_body), p_kind, nullif(trim(coalesce(p_related_path, '')), ''))
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.admin_send_notification(uuid, text, text, text, text) from public, anon;
grant execute on function public.admin_send_notification(uuid, text, text, text, text) to authenticated;

-- 7. Admin-only RPC: summary KPIs for the upcoming Admin Dashboard
create or replace function public.admin_dashboard_summary()
returns table (
  total_users bigint,
  total_admins bigint,
  active_products bigint,
  low_stock_variants bigint,
  total_orders bigint,
  pending_requests bigint,
  non_cancelled_revenue numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only store administrators can view dashboard metrics.';
  end if;

  return query
  select
    (select count(*) from auth.users)::bigint,
    (select count(*) from auth.users where coalesce(raw_app_meta_data -> 'roles', '[]'::jsonb) ? 'admin')::bigint,
    (select count(*) from public.products where active)::bigint,
    (select count(*) from public.product_variants where active and stock_quantity is not null and stock_quantity <= 5)::bigint,
    (select count(*) from public.orders)::bigint,
    (select count(*) from public.order_requests where status = 'pending')::bigint,
    coalesce((
      select sum(greatest(subtotal - discount_amount - promo_discount_amount, 0))
      from public.orders
      where status <> 'cancelled'
    ), 0)::numeric;
end;
$$;

revoke all on function public.admin_dashboard_summary() from public, anon;
grant execute on function public.admin_dashboard_summary() to authenticated;
