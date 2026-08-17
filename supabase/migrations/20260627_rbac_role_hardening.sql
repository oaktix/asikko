-- ============================================================================
-- ASIKKO RBAC hardening
-- Roles become authoritative in `profiles`; users cannot escalate their own
-- role; admin checks stop trusting client-settable user_metadata.
-- Run via `supabase db push` or paste into the Supabase SQL Editor.
-- ============================================================================

-- Authoritative admin check. SECURITY DEFINER bypasses RLS so it can read
-- profiles.role without triggering policy recursion.
create or replace function public.is_admin()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('admin', 'super_admin')
  );
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated, anon, service_role;

-- ----------------------------------------------------------------------------
-- Bootstrap the owner account as super_admin (idempotent).
-- Runs BEFORE the self-role trigger is created.
-- ----------------------------------------------------------------------------
insert into public.profiles (id, role, full_name)
select u.id, 'super_admin', coalesce(u.raw_user_meta_data ->> 'full_name', 'ASIKKO Owner')
from auth.users u
where lower(u.email) = 'gahdejtheprince@gmail.com'
on conflict (id) do update set role = 'super_admin';

-- ----------------------------------------------------------------------------
-- Replace the metadata-based PROFILES admin policies with profiles-based ones
-- (so an attacker who sets user_metadata.role = admin gains nothing).
-- ----------------------------------------------------------------------------
drop policy if exists "Admins read all profiles" on public.profiles;
create policy "Admins read all profiles"
  on public.profiles for select
  using (public.is_admin());

drop policy if exists "Admin can update role on any profile" on public.profiles;
drop policy if exists "Admins can update any profile" on public.profiles;
create policy "Admins can update any profile"
  on public.profiles for update
  using (public.is_admin())
  with check (true);

-- ----------------------------------------------------------------------------
-- Prevent self role escalation. Admins changing OTHER users' roles still works;
-- the service_role (server-side / scripts) bypasses this guard.
-- ----------------------------------------------------------------------------
create or replace function public.prevent_self_role_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (new.role is distinct from old.role)
     and new.id = auth.uid()
     and coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'You cannot change your own role';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_prevent_self_role_change on public.profiles;
create trigger trg_prevent_self_role_change
  before update on public.profiles
  for each row execute function public.prevent_self_role_change();

-- ============================================================================
-- NOTE: other tables (events, coupons, professionals_*) still have admin RLS
-- policies that read `auth.jwt() -> 'user_metadata' ->> 'role'`. Those are the
-- same exploitable pattern for DATA access. A follow-up migration should swap
-- each of them to `public.is_admin()`. (App route/UI access is already safe.)
-- ============================================================================
