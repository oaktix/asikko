-- ============================================================================
-- Event Reviews & Ratings
--
-- The base schema already ships a dormant `reviews` table (schema.sql). Rather
-- than creating a parallel `event_reviews` table, we EXTEND `reviews` with the
-- verified-attendee fields from the feature plan and add an aggregate view.
--
-- Rules:
--   * One review per user per event (unique(event_id, user_id)).
--   * Reviews are tied to a verified ticket (ticket_id set only when the reviewer
--     actually attended / owns a used or checked-in ticket). Verified at the API
--     layer; ticket_id is a display/trust marker, never a hard gate.
--   * is_hidden lets admins/organizers soft-hide abusive or spam reviews.
-- ============================================================================

-- Verified-attendee + moderation columns (idempotent).
alter table public.reviews
  add column if not exists ticket_id uuid references public.tickets(id) on delete set null;

alter table public.reviews
  add column if not exists is_hidden boolean not null default false;

create index if not exists idx_reviews_event on public.reviews (event_id);
create index if not exists idx_reviews_user on public.reviews (user_id);
create index if not exists idx_reviews_hidden on public.reviews (is_hidden);

-- One review per user per event. PostgreSQL has no `ADD CONSTRAINT IF NOT
-- EXISTS`, so guard with a DO block. Table is dormant (no data), so a fresh
-- unique constraint is safe.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'reviews_event_user_unique'
      and conrelid = 'public.reviews'::regclass
  ) then
    alter table public.reviews
      add constraint reviews_event_user_unique unique (event_id, user_id);
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Aggregate view — one row per event with average rating + visible count.
-- ---------------------------------------------------------------------------
create or replace view public.event_rating_summary as
  select
    event_id,
    round(avg(rating)::numeric, 1) as avg_rating,
    count(*)::bigint as review_count
  from public.reviews
  where is_hidden = false
  group by event_id;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.reviews enable row level security;

-- Everyone can read visible reviews; hidden ones are only for admins/organizers.
drop policy if exists "Everyone can view reviews" on public.reviews;
create policy "Everyone can view visible reviews"
  on public.reviews
  for select
  using (is_hidden = false);

-- Organizers can read ALL reviews (incl. hidden) for their own events.
drop policy if exists "Organizers read own-event reviews" on public.reviews;
create policy "Organizers read own-event reviews"
  on public.reviews
  for select
  using (
    exists (
      select 1 from public.events e
      where e.id = reviews.event_id and e.organizer_id = auth.uid()
    )
  );

-- Users can submit their own reviews (ownership enforced at the API layer by
-- checking ticket ownership; this policy guards the FK).
drop policy if exists "Users can post reviews" on public.reviews;
create policy "Users can post reviews"
  on public.reviews
  for insert
  with check (auth.uid() = user_id);

-- Users can update / delete their own reviews.
drop policy if exists "Users update own reviews" on public.reviews;
create policy "Users update own reviews"
  on public.reviews
  for update
  using (auth.uid() = user_id);

drop policy if exists "Users delete own reviews" on public.reviews;
create policy "Users delete own reviews"
  on public.reviews
  for delete
  using (auth.uid() = user_id);

-- Admins manage everything.
drop policy if exists "Admins manage all reviews" on public.reviews;
create policy "Admins manage all reviews"
  on public.reviews
  for all
  using (public.is_admin());