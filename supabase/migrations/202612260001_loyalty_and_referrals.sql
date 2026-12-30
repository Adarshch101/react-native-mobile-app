alter table public.orders
  add column if not exists discount_amount numeric(10, 2) not null default 0
    check (discount_amount >= 0),
  add column if not exists points_redeemed integer not null default 0
    check (points_redeemed >= 0);

create table public.loyalty_accounts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  referral_code text not null unique
    check (referral_code ~ '^[A-F0-9]{16}$'),
  referred_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check (referred_by is null or referred_by <> user_id)
);

create table public.loyalty_points_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  order_id uuid not null references public.orders (id) on delete cascade,
  transaction_type text not null
    check (transaction_type in (
      'order_earned',
      'referral_inviter',
      'referral_new_customer',
      'redemption',
      'redemption_refund'
    )),
  points_delta integer not null check (
    (transaction_type = 'redemption' and points_delta < 0)
    or (transaction_type <> 'redemption' and points_delta > 0)
  ),
  created_at timestamptz not null default now(),
  unique (user_id, order_id, transaction_type)
);

create table public.loyalty_referral_rewards (
  referred_user_id uuid primary key references auth.users (id) on delete cascade,
  qualifying_order_id uuid not null unique references public.orders (id) on delete cascade,
  created_at timestamptz not null default now()
);

create index loyalty_points_user_created_idx
  on public.loyalty_points_ledger (user_id, created_at desc);
create index loyalty_points_order_idx
  on public.loyalty_points_ledger (order_id);
create index orders_loyalty_delivery_idx
  on public.orders (user_id, delivered_at)
  where status = 'delivered' and delivered_at is not null;

create or replace function public.refund_points_for_cancelled_order()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status is distinct from 'cancelled'
    and new.status = 'cancelled'
    and new.points_redeemed > 0 then
    insert into public.loyalty_points_ledger
      (user_id, order_id, transaction_type, points_delta)
    values (new.user_id, new.id, 'redemption_refund', new.points_redeemed)
    on conflict (user_id, order_id, transaction_type) do nothing;
  end if;
  return new;
end;
$$;

create trigger orders_refund_loyalty_points_on_cancel
  after update of status on public.orders
  for each row execute function public.refund_points_for_cancelled_order();

create or replace function public.refund_points_for_approved_return()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_points_redeemed integer;
begin
  if old.status is distinct from 'approved'
    and new.status = 'approved'
    and new.request_type = 'return' then
    select o.user_id, o.points_redeemed
    into v_user_id, v_points_redeemed
    from public.orders o
    where o.id = new.order_id;

    if v_points_redeemed > 0 then
      insert into public.loyalty_points_ledger
        (user_id, order_id, transaction_type, points_delta)
      values (v_user_id, new.order_id, 'redemption_refund', v_points_redeemed)
      on conflict (user_id, order_id, transaction_type) do nothing;
    end if;
  end if;
  return new;
end;
$$;

create trigger order_requests_refund_loyalty_points_on_return
  after update of status on public.order_requests
  for each row execute function public.refund_points_for_approved_return();

alter table public.loyalty_accounts enable row level security;
alter table public.loyalty_points_ledger enable row level security;
alter table public.loyalty_referral_rewards enable row level security;

revoke all on table public.loyalty_accounts,
  public.loyalty_points_ledger,
  public.loyalty_referral_rewards
  from public, anon, authenticated;

create policy "Users read their own loyalty account"
  on public.loyalty_accounts for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users read their own loyalty ledger"
  on public.loyalty_points_ledger for select
  to authenticated
  using ((select auth.uid()) = user_id);

grant select on public.loyalty_accounts to authenticated;
grant select on public.loyalty_points_ledger to authenticated;

create or replace function public.ensure_loyalty_account()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_referral_code text;
begin
  if v_user_id is null then
    raise exception 'Sign in to access loyalty rewards.';
  end if;

  select a.referral_code into v_referral_code
  from public.loyalty_accounts a
  where a.user_id = v_user_id;
  if found then
    return v_referral_code;
  end if;

  loop
    v_referral_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 16));
    insert into public.loyalty_accounts (user_id, referral_code)
    values (v_user_id, v_referral_code)
    on conflict do nothing;
    if found then
      return v_referral_code;
    end if;

    select a.referral_code into v_referral_code
    from public.loyalty_accounts a
    where a.user_id = v_user_id;
    if found then
      return v_referral_code;
    end if;
  end loop;
end;
$$;

create or replace function public.process_loyalty_rewards(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order record;
  v_referrer_id uuid;
  v_reward_created boolean;
  v_earned_points integer;
begin
  if auth.uid() is null or auth.uid() <> p_user_id then
    raise exception 'You can only process rewards for your own account.';
  end if;

  perform 1
  from public.loyalty_accounts a
  where a.user_id = p_user_id
  for update;
  if not found then
    raise exception 'The loyalty account could not be found.';
  end if;

  select a.referred_by into v_referrer_id
  from public.loyalty_accounts a
  where a.user_id = p_user_id;

  for v_order in
    select o.id, greatest(o.subtotal - o.discount_amount, 0) as eligible_spend
    from public.orders o
    where o.user_id = p_user_id
      and o.status = 'delivered'
      and o.delivered_at < now() - interval '30 days'
      and not exists (
        select 1
        from public.order_requests r
        where r.order_id = o.id
          and r.request_type = 'return'
          and r.status in ('pending', 'approved')
      )
    order by o.delivered_at, o.id
  loop
    v_earned_points := floor(v_order.eligible_spend)::integer;
    if v_earned_points > 0 then
      insert into public.loyalty_points_ledger
        (user_id, order_id, transaction_type, points_delta)
      values (p_user_id, v_order.id, 'order_earned', v_earned_points)
      on conflict (user_id, order_id, transaction_type) do nothing;
    end if;

    if v_referrer_id is not null then
      insert into public.loyalty_referral_rewards
        (referred_user_id, qualifying_order_id)
      values (p_user_id, v_order.id)
      on conflict (referred_user_id) do nothing;
      v_reward_created := found;

      if v_reward_created then
        insert into public.loyalty_points_ledger
          (user_id, order_id, transaction_type, points_delta)
        values
          (p_user_id, v_order.id, 'referral_new_customer', 500),
          (v_referrer_id, v_order.id, 'referral_inviter', 500)
        on conflict (user_id, order_id, transaction_type) do nothing;
      end if;
    end if;
  end loop;
end;
$$;

create or replace function public.get_loyalty_summary()
returns table (
  points_balance bigint,
  referral_code text,
  referral_applied boolean,
  points_per_dollar integer,
  points_per_dollar_off integer,
  max_redemption_percent integer,
  referral_bonus_points integer,
  return_window_days integer
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_referral_code text;
begin
  if v_user_id is null then
    raise exception 'Sign in to access loyalty rewards.';
  end if;

  v_referral_code := public.ensure_loyalty_account();
  perform public.process_loyalty_rewards(v_user_id);

  return query
  select
    coalesce(sum(l.points_delta), 0)::bigint,
    v_referral_code,
    a.referred_by is not null,
    1,
    100,
    20,
    500,
    30
  from public.loyalty_accounts a
  left join public.loyalty_points_ledger l on l.user_id = a.user_id
  where a.user_id = v_user_id
  group by a.referred_by;
end;
$$;

create or replace function public.apply_referral_code(p_referral_code text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_referrer_id uuid;
  v_referred_by uuid;
begin
  if v_user_id is null then
    raise exception 'Sign in before applying a referral code.';
  end if;

  perform public.ensure_loyalty_account();
  select a.referred_by into v_referred_by
  from public.loyalty_accounts a
  where a.user_id = v_user_id
  for update;
  if v_referred_by is not null then
    raise exception 'A referral code has already been applied to this account.';
  end if;
  if exists (select 1 from public.orders o where o.user_id = v_user_id) then
    raise exception 'Referral codes must be applied before your first order.';
  end if;

  select a.user_id into v_referrer_id
  from public.loyalty_accounts a
  where a.referral_code = upper(trim(coalesce(p_referral_code, '')));
  if v_referrer_id is null then
    raise exception 'That referral code was not found.';
  end if;
  if v_referrer_id = v_user_id then
    raise exception 'You cannot apply your own referral code.';
  end if;

  update public.loyalty_accounts
  set referred_by = v_referrer_id
  where user_id = v_user_id;
end;
$$;

create or replace function public.place_order(
  p_items jsonb,
  p_shipping_address jsonb,
  p_points_to_redeem integer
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
  v_points_balance bigint;
  v_max_points integer;
  v_discount numeric(10, 2);
begin
  if v_user_id is null then
    raise exception 'Sign in before placing an order.';
  end if;
  if p_points_to_redeem is null or p_points_to_redeem < 0 then
    raise exception 'The points redemption amount must be a nonnegative whole number.';
  end if;

  perform public.ensure_loyalty_account();
  perform public.process_loyalty_rewards(v_user_id);
  perform 1
  from public.loyalty_accounts a
  where a.user_id = v_user_id
  for update;

  v_order_id := public.place_order(p_items, p_shipping_address);
  select o.subtotal into v_subtotal
  from public.orders o
  where o.id = v_order_id and o.user_id = v_user_id;

  select coalesce(sum(l.points_delta), 0)::bigint
  into v_points_balance
  from public.loyalty_points_ledger l
  where l.user_id = v_user_id;
  v_max_points := floor(v_subtotal * 20)::integer;
  if p_points_to_redeem > v_points_balance then
    raise exception 'You do not have enough points for this redemption.';
  end if;
  if p_points_to_redeem > v_max_points then
    raise exception 'Points redemption cannot exceed 20 percent of the order subtotal.';
  end if;

  v_discount := p_points_to_redeem::numeric / 100;
  update public.orders
  set discount_amount = v_discount,
      points_redeemed = p_points_to_redeem
  where id = v_order_id and user_id = v_user_id;

  if p_points_to_redeem > 0 then
    insert into public.loyalty_points_ledger
      (user_id, order_id, transaction_type, points_delta)
    values (v_user_id, v_order_id, 'redemption', -p_points_to_redeem);
  end if;

  return v_order_id;
end;
$$;

revoke all on function public.ensure_loyalty_account() from public, anon, authenticated;
revoke all on function public.process_loyalty_rewards(uuid) from public, anon, authenticated;
revoke all on function public.refund_points_for_cancelled_order() from public, anon, authenticated;
revoke all on function public.refund_points_for_approved_return() from public, anon, authenticated;
revoke all on function public.get_loyalty_summary() from public, anon;
grant execute on function public.get_loyalty_summary() to authenticated;
revoke all on function public.apply_referral_code(text) from public, anon;
grant execute on function public.apply_referral_code(text) to authenticated;
revoke all on function public.place_order(jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.place_order(jsonb, jsonb, integer) from public, anon;
grant execute on function public.place_order(jsonb, jsonb, integer) to authenticated;
