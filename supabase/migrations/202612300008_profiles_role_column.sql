-- Expose a read-only, trigger-synced `role` column on public.profiles ('user' | 'admin')
-- so roles are visible right inside Supabase Table Editor -> profiles.
-- Authoritative source remains auth.users.raw_app_meta_data -> 'roles' (tamper-proof).

alter table public.profiles
  add column if not exists role text not null default 'user'
    check (role in ('user', 'admin'));

-- Backfill existing profiles from auth.users.raw_app_meta_data
update public.profiles p
set role = case
  when coalesce(u.raw_app_meta_data -> 'roles', '[]'::jsonb) ? 'admin' then 'admin'
  else 'user'
end
from auth.users u
where u.id = p.id;

-- 1. Keep profiles.role synced whenever auth.users.raw_app_meta_data changes
create or replace function public.sync_profile_role_from_auth()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text := case
    when coalesce(new.raw_app_meta_data -> 'roles', '[]'::jsonb) ? 'admin' then 'admin'
    else 'user'
  end;
begin
  update public.profiles
  set role = v_role
  where id = new.id
    and role is distinct from v_role;
  return new;
end;
$$;

drop trigger if exists auth_users_sync_profile_role on auth.users;
create trigger auth_users_sync_profile_role
  after insert or update of raw_app_meta_data on auth.users
  for each row execute function public.sync_profile_role_from_auth();

-- 2. Prevent direct tampering with profiles.role (always enforce the real auth.users role)
create or replace function public.enforce_profile_role_readonly()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
begin
  if tg_op = 'INSERT' or new.role is distinct from old.role then
    select case
      when coalesce(u.raw_app_meta_data -> 'roles', '[]'::jsonb) ? 'admin' then 'admin'
      else 'user'
    end
    into v_role
    from auth.users u
    where u.id = new.id;

    new.role := coalesce(v_role, 'user');
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_enforce_role_readonly on public.profiles;
create trigger profiles_enforce_role_readonly
  before insert or update on public.profiles
  for each row execute function public.enforce_profile_role_readonly();
