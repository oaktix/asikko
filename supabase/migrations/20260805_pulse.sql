-- ============================================================================
-- Asikko Pulse — «Never Miss the Moments That Matter.»
--
-- Phase A foundation: the shared backbone for follows, organizer updates,
-- view tracking, personalised discovery scoring, and a channel-agnostic
-- notification system (email + in-app inbox, extensible to push/sms/whatsapp).
--
-- Conventions:
--   * Idempotent: create ... if not exists / drop policy if exists then create.
--   * RLS enabled on every new table.
--   * Owner policies use auth.uid(); admin policies use public.is_admin()
--     (SECURITY DEFINER, already exists). Never gate on user_metadata.
--   * Helper functions are SECURITY DEFINER STABLE so public/anon paths can read
--     aggregate counts irrespective of RLS.
--
-- NOTE on email preferences:
--   profiles.email_notifications jsonb already holds:
--     {purchase_confirmations, event_reminders, recommendations,
--      vendor_promotions, price_drops}
--   Pulse EXTENDS this same jsonb (no parallel table, no DDL needed for jsonb
--   keys) with three NEW keys, each defaulting to TRUE when absent (opt-out
--   model, handled in app code — src/lib/notifications/dispatch.ts):
--       organizer_updates    — alerts when a followed organizer posts an update
--       new_event_alerts     — alerts when a followed organizer publishes an event
--       saved_event_alerts   — alerts about events the user saved (saved_events)
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. follows — a user follows an organizer (semi-public for counts)
-- ---------------------------------------------------------------------------
create table if not exists public.follows (
  id uuid primary key default gen_random_uuid(),
  follower_id uuid not null references public.profiles(id) on delete cascade,
  organizer_id uuid not null references public.profiles(id) on delete cascade,
  source text default 'manual',                 -- manual | checkout | ...
  created_at timestamptz default now(),
  unique (follower_id, organizer_id)
);

create index if not exists idx_follows_organizer on public.follows (organizer_id);
create index if not exists idx_follows_follower on public.follows (follower_id);

alter table public.follows enable row level security;

-- Follows are semi-public (counts are surfaced publicly). Any authenticated
-- user may read follow rows; the follower + admins additionally always can.
drop policy if exists "Anyone authenticated can read follows" on public.follows;
create policy "Anyone authenticated can read follows" on public.follows
  for select using (auth.role() = 'authenticated');

drop policy if exists "Follower inserts own follow" on public.follows;
create policy "Follower inserts own follow" on public.follows
  for insert with check (auth.uid() = follower_id);

drop policy if exists "Follower deletes own follow" on public.follows;
create policy "Follower deletes own follow" on public.follows
  for delete using (auth.uid() = follower_id);

drop policy if exists "Admins manage all follows" on public.follows;
create policy "Admins manage all follows" on public.follows
  for all using (public.is_admin());

-- Aggregate helpers (SECURITY DEFINER so anon/public counts work under RLS).
create or replace function public.follower_count(p_organizer_id uuid)
returns integer as $$
  select coalesce(count(*), 0)::int
  from public.follows
  where organizer_id = p_organizer_id;
$$ language sql security definer stable;

create or replace function public.is_following(p_follower uuid, p_organizer uuid)
returns boolean as $$
  select exists (
    select 1 from public.follows
    where follower_id = p_follower and organizer_id = p_organizer
  );
$$ language sql security definer stable;

grant execute on function public.follower_count(uuid) to anon, authenticated, service_role;
grant execute on function public.is_following(uuid, uuid) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. organizer_updates — short posts an organizer broadcasts to followers
-- ---------------------------------------------------------------------------
create table if not exists public.organizer_updates (
  id uuid primary key default gen_random_uuid(),
  organizer_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  body text not null,
  event_id uuid references public.events(id) on delete set null,   -- optional link
  created_at timestamptz default now(),
  published_at timestamptz
);

create index if not exists idx_organizer_updates_org_created
  on public.organizer_updates (organizer_id, created_at desc);

alter table public.organizer_updates enable row level security;

-- Published updates are public (anon may read where published_at is not null).
drop policy if exists "Published updates are public" on public.organizer_updates;
create policy "Published updates are public" on public.organizer_updates
  for select using (published_at is not null);

-- The owning organizer can fully manage their own rows (incl. drafts).
drop policy if exists "Organizer reads own updates" on public.organizer_updates;
create policy "Organizer reads own updates" on public.organizer_updates
  for select using (auth.uid() = organizer_id);

drop policy if exists "Organizer inserts own updates" on public.organizer_updates;
create policy "Organizer inserts own updates" on public.organizer_updates
  for insert with check (auth.uid() = organizer_id);

drop policy if exists "Organizer updates own updates" on public.organizer_updates;
create policy "Organizer updates own updates" on public.organizer_updates
  for update using (auth.uid() = organizer_id) with check (auth.uid() = organizer_id);

drop policy if exists "Organizer deletes own updates" on public.organizer_updates;
create policy "Organizer deletes own updates" on public.organizer_updates
  for delete using (auth.uid() = organizer_id);

drop policy if exists "Admins manage all organizer updates" on public.organizer_updates;
create policy "Admins manage all organizer updates" on public.organizer_updates
  for all using (public.is_admin());

-- ---------------------------------------------------------------------------
-- 3. event_views — impression + "Recently Viewed" signal (anon allowed)
-- ---------------------------------------------------------------------------
create table if not exists public.event_views (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,   -- nullable for anon
  event_id uuid not null references public.events(id) on delete cascade,
  viewed_at timestamptz default now()
);

create index if not exists idx_event_views_user_viewed
  on public.event_views (user_id, viewed_at desc);
create index if not exists idx_event_views_event on public.event_views (event_id);

alter table public.event_views enable row level security;

-- Inserts are permissive (impression counting): a logged-in user may log their
-- own view; anonymous impressions (user_id is null) are allowed too.
drop policy if exists "Insert own or anon event view" on public.event_views;
create policy "Insert own or anon event view" on public.event_views
  for insert with check (user_id is null or auth.uid() = user_id);

-- Reads are restricted to the owner (+ admins). Anon rows are not readable.
drop policy if exists "Owner reads own event views" on public.event_views;
create policy "Owner reads own event views" on public.event_views
  for select using (auth.uid() = user_id);

drop policy if exists "Admins read all event views" on public.event_views;
create policy "Admins read all event views" on public.event_views
  for all using (public.is_admin());

-- ---------------------------------------------------------------------------
-- 4. discovery_scores — precomputed per-user event relevance (service-role writes)
-- ---------------------------------------------------------------------------
create table if not exists public.discovery_scores (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  event_id uuid not null references public.events(id) on delete cascade,
  score numeric(10,4) not null default 0,
  reasons jsonb default '[]'::jsonb,
  computed_at timestamptz default now(),
  unique (user_id, event_id)
);

create index if not exists idx_discovery_scores_user_score
  on public.discovery_scores (user_id, score desc);

alter table public.discovery_scores enable row level security;

-- Owner may read their own scores. No public insert/update policy → only the
-- service role (which bypasses RLS) writes these (cron / discovery lib).
drop policy if exists "Owner reads own discovery scores" on public.discovery_scores;
create policy "Owner reads own discovery scores" on public.discovery_scores
  for select using (auth.uid() = user_id);

drop policy if exists "Admins manage all discovery scores" on public.discovery_scores;
create policy "Admins manage all discovery scores" on public.discovery_scores
  for all using (public.is_admin());

-- ---------------------------------------------------------------------------
-- 5. notification_history — audit log of every dispatch attempt (service-role writes)
-- ---------------------------------------------------------------------------
create table if not exists public.notification_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  channel text not null,                          -- email | in_app | push | sms | whatsapp
  type text not null,                             -- organizer_update | new_event | recommendation_digest | saved_event_alert
  subject text,
  payload jsonb default '{}'::jsonb,
  status text not null default 'sent',            -- sent | failed | skipped
  error text,
  created_at timestamptz default now()
);

create index if not exists idx_notification_history_user_created
  on public.notification_history (user_id, created_at desc);

alter table public.notification_history enable row level security;

-- Owner may read their own history. Writes are service-role only.
drop policy if exists "Owner reads own notification history" on public.notification_history;
create policy "Owner reads own notification history" on public.notification_history
  for select using (auth.uid() = user_id);

drop policy if exists "Admins manage all notification history" on public.notification_history;
create policy "Admins manage all notification history" on public.notification_history
  for all using (public.is_admin());

-- ---------------------------------------------------------------------------
-- 6. notifications — the in-app inbox (service-role writes, owner reads/marks read)
-- ---------------------------------------------------------------------------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null,
  title text not null,
  body text,
  link text,
  read_at timestamptz,
  created_at timestamptz default now()
);

create index if not exists idx_notifications_user_created
  on public.notifications (user_id, created_at desc);

alter table public.notifications enable row level security;

-- Owner may read + update (mark read) own rows. Inserts are service-role only.
drop policy if exists "Owner reads own notifications" on public.notifications;
create policy "Owner reads own notifications" on public.notifications
  for select using (auth.uid() = user_id);

drop policy if exists "Owner updates own notifications" on public.notifications;
create policy "Owner updates own notifications" on public.notifications
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Admins manage all notifications" on public.notifications;
create policy "Admins manage all notifications" on public.notifications
  for all using (public.is_admin());

-- ---------------------------------------------------------------------------
-- Make PostgREST pick up the new tables + functions immediately.
-- ---------------------------------------------------------------------------
notify pgrst, 'reload schema';
