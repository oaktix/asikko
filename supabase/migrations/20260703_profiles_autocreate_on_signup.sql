-- ============================================================
-- PROFILES — AUTO-CREATE ON SIGNUP (fix missing profile rows)
-- ASIKKO
-- Created: 2026-07-03
-- ============================================================
--
-- BUG: the `profiles` table had SELECT and UPDATE RLS policies but NO INSERT
-- policy, and there was no signup trigger. Every app-side attempt to create a
-- profile row (in /signup and the email-confirmation callback) was silently
-- blocked by RLS, leaving confirmed users with NO profiles row. Because every
-- server-side role check reads `profiles.role` authoritatively and falls back
-- to 'user' when the row is missing, an organizer (role=vendor in metadata) was
-- bounced off /organizer to the attendee dashboard.
--
-- FIX (canonical Supabase pattern):
--  1. A SECURITY DEFINER trigger on auth.users that creates the profiles row
--     from signup metadata, bypassing RLS — works for ALL signup paths
--     (immediate session, email confirmation, future OAuth).
--  2. An INSERT RLS policy so the app's own upsert path also succeeds.
--  3. Backfill profiles for existing confirmed users that have no row.
--
-- Role is CLAMPED to self-assignable values (user/vendor/professional); admin
-- and super_admin can never be granted from client-supplied metadata.
-- ─────────────────────────────────────────────────────────────

-- 1. Auto-create profile on new auth user --------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  desired_role text := coalesce(nullif(meta->>'role', ''), 'user');
  safe_role text;
begin
  if desired_role in ('user', 'vendor', 'professional') then
    safe_role := desired_role;
  else
    safe_role := 'user';
  end if;

  insert into public.profiles (id, full_name, role, phone, vendor_details)
  values (
    new.id,
    nullif(meta->>'full_name', ''),
    safe_role,
    nullif(meta->>'phone', ''),
    case
      when safe_role = 'vendor' then coalesce(meta->'vendor_details', '{}'::jsonb)
      else '{}'::jsonb
    end
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 2. INSERT policy so the app-side upsert path also works -----------------
drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles
  for insert
  to authenticated
  with check (auth.uid() = id);

-- 3. Backfill confirmed users that have no profile row -------------------
insert into public.profiles (id, full_name, role, phone, vendor_details)
select
  u.id,
  nullif(u.raw_user_meta_data->>'full_name', ''),
  case
    when u.raw_user_meta_data->>'role' in ('user', 'vendor', 'professional')
      then u.raw_user_meta_data->>'role'
    else 'user'
  end,
  nullif(u.raw_user_meta_data->>'phone', ''),
  case
    when u.raw_user_meta_data->>'role' = 'vendor'
      then coalesce(u.raw_user_meta_data->'vendor_details', '{}'::jsonb)
    else '{}'::jsonb
  end
from auth.users u
left join public.profiles p on p.id = u.id
where p.id is null
on conflict (id) do nothing;
