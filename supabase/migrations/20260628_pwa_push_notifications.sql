-- =============================================================================
-- Asikko PWA — Phase 3: Push notifications
-- =============================================================================
-- Idempotent. RLS on every table (owner via auth.uid() + admin via
-- public.is_admin()). Reuses the EXISTING notification_history audit table
-- (created in 20260805_pulse.sql) rather than recreating it; we add a nullable
-- dedupe key idempotently below.
--
-- Tables:
--   * push_subscriptions       — one row per browser/device Web Push endpoint.
--   * notification_preferences — per-user push categories + quiet hours.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. push_subscriptions
-- -----------------------------------------------------------------------------
create table if not exists public.push_subscriptions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles(id) on delete cascade,
  endpoint     text not null unique,
  p256dh       text not null,
  auth         text not null,
  user_agent   text,
  platform     text,
  created_at   timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

create index if not exists idx_push_subscriptions_user
  on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

drop policy if exists "Owner reads own push subscriptions" on public.push_subscriptions;
create policy "Owner reads own push subscriptions" on public.push_subscriptions
  for select using (auth.uid() = user_id);

drop policy if exists "Owner inserts own push subscriptions" on public.push_subscriptions;
create policy "Owner inserts own push subscriptions" on public.push_subscriptions
  for insert with check (auth.uid() = user_id);

drop policy if exists "Owner updates own push subscriptions" on public.push_subscriptions;
create policy "Owner updates own push subscriptions" on public.push_subscriptions
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Owner deletes own push subscriptions" on public.push_subscriptions;
create policy "Owner deletes own push subscriptions" on public.push_subscriptions
  for delete using (auth.uid() = user_id);

drop policy if exists "Admins manage all push subscriptions" on public.push_subscriptions;
create policy "Admins manage all push subscriptions" on public.push_subscriptions
  for all using (public.is_admin());

-- -----------------------------------------------------------------------------
-- 2. notification_preferences
-- -----------------------------------------------------------------------------
create table if not exists public.notification_preferences (
  user_id         uuid primary key references public.profiles(id) on delete cascade,
  categories      jsonb not null default '{}'::jsonb,
  quiet_hours     jsonb not null default '{"start":"22:00","end":"07:00","tz":null}'::jsonb,
  critical_bypass boolean not null default false,
  channels        jsonb not null default '{"push":true,"email":true}'::jsonb,
  updated_at      timestamptz not null default now()
);

alter table public.notification_preferences enable row level security;

drop policy if exists "Owner reads own notification preferences" on public.notification_preferences;
create policy "Owner reads own notification preferences" on public.notification_preferences
  for select using (auth.uid() = user_id);

drop policy if exists "Owner inserts own notification preferences" on public.notification_preferences;
create policy "Owner inserts own notification preferences" on public.notification_preferences
  for insert with check (auth.uid() = user_id);

drop policy if exists "Owner updates own notification preferences" on public.notification_preferences;
create policy "Owner updates own notification preferences" on public.notification_preferences
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Admins manage all notification preferences" on public.notification_preferences;
create policy "Admins manage all notification preferences" on public.notification_preferences
  for all using (public.is_admin());

-- -----------------------------------------------------------------------------
-- 3. notification_history — REUSE the existing audit table.
--    Add an optional dedupe key so callers can suppress duplicate fan-outs.
-- -----------------------------------------------------------------------------
alter table public.notification_history
  add column if not exists dedupe_key text;

create index if not exists idx_notification_history_dedupe
  on public.notification_history (dedupe_key)
  where dedupe_key is not null;
