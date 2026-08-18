-- ============================================================================
-- Event Waitlist — attendee-facing "join waitlist" flow for sold-out events.
--
-- Distinct from the existing admin-side approval state
-- (tickets.registration_status='waitlist', used for FREE events). This table
-- powers a PAID-event waitlist: when a ticket is released (refund/cancel), the
-- head of the queue is notified via email with a 24h claim window.
-- ============================================================================

create table if not exists public.event_waitlist (
  id uuid primary key default gen_random_uuid(),
  event_id uuid references public.events(id) on delete cascade not null,
  ticket_type text not null default 'General',
  user_id uuid references public.profiles(id) on delete cascade not null,
  email text not null,
  position integer not null,
  claim_token text,                           -- emailed claim link (one-time)
  notified_at timestamptz,                    -- when we emailed "a spot opened up"
  claimed_at timestamptz,                     -- when the user clicked claim
  claim_expires_at timestamptz,               -- 24h to claim before next in line
  created_at timestamptz default now(),
  unique (event_id, ticket_type, user_id)
);

create index if not exists idx_event_waitlist_event on public.event_waitlist (event_id, ticket_type, position);
create index if not exists idx_event_waitlist_claim on public.event_waitlist (claim_token) where claim_token is not null;
create index if not exists idx_event_waitlist_user on public.event_waitlist (user_id);

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.event_waitlist enable row level security;

-- Users see their own waitlist entries.
drop policy if exists "Users view own waitlist entries" on public.event_waitlist;
create policy "Users view own waitlist entries"
  on public.event_waitlist
  for select
  using (auth.uid() = user_id);

-- Users join / leave the waitlist themselves.
drop policy if exists "Users join waitlist" on public.event_waitlist;
create policy "Users join waitlist"
  on public.event_waitlist
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users leave waitlist" on public.event_waitlist;
create policy "Users leave waitlist"
  on public.event_waitlist
  for delete
  using (auth.uid() = user_id);

-- Organizers see their event's waitlist.
drop policy if exists "Organizers view event waitlists" on public.event_waitlist;
create policy "Organizers view event waitlists"
  on public.event_waitlist
  for select
  using (
    exists (
      select 1 from public.events e
      where e.id = event_waitlist.event_id and e.organizer_id = auth.uid()
    )
  );

-- Admins manage everything.
drop policy if exists "Admins manage waitlist" on public.event_waitlist;
create policy "Admins manage waitlist"
  on public.event_waitlist
  for all
  using (public.is_admin());

-- ---------------------------------------------------------------------------
-- Helper: next waitlist position for an event/tier.
-- SECURITY DEFINER so server-side calls work irrespective of RLS.
-- ---------------------------------------------------------------------------
create or replace function public.waitlist_next_position(p_event_id uuid, p_ticket_type text)
returns integer as $$
  select coalesce(max(position), 0) + 1
  from public.event_waitlist
  where event_id = p_event_id and ticket_type = p_ticket_type;
$$ language sql security definer stable;