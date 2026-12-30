-- Recurring departures (transport routes) and the annual website plan.
-- A route is an events row with has_departures = true. Each scheduled trip is a
-- row in event_departures with its own fares, capacity and sales cutoff.
-- Idempotent: safe to re-run.

-- 1. Route settings on events ------------------------------------------------
alter table public.events add column if not exists has_departures boolean not null default false;
alter table public.events add column if not exists departure_sales_cutoff_minutes integer;
alter table public.events add column if not exists cancellation_policy text not null default 'none';
alter table public.events add column if not exists cancel_until_minutes integer;
alter table public.events add column if not exists route_origin text;
alter table public.events add column if not exists route_destination text;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'events_cancellation_policy_check') then
    alter table public.events add constraint events_cancellation_policy_check
      check (cancellation_policy in ('none', 'allowed'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'events_departure_cutoff_check') then
    alter table public.events add constraint events_departure_cutoff_check
      check (departure_sales_cutoff_minutes is null or departure_sales_cutoff_minutes >= 0);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'events_cancel_until_check') then
    alter table public.events add constraint events_cancel_until_check
      check (cancel_until_minutes is null or cancel_until_minutes >= 0);
  end if;
end $$;

-- 2. Departures ----------------------------------------------------------------
create table if not exists public.event_departures (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  departs_at timestamptz not null,
  boards_at timestamptz,
  status text not null default 'scheduled' check (status in ('scheduled', 'cancelled')),
  -- Fare and capacity snapshot per tier: [{name, price, capacity, is_closed, ...}]
  tiers jsonb not null default '[]'::jsonb,
  cancelled_at timestamptz,
  cancel_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (event_id, departs_at)
);
create index if not exists event_departures_event_idx on public.event_departures (event_id, departs_at);

alter table public.event_departures enable row level security;

-- Buyers see scheduled departures of published routes. Writes go through the
-- service role only (organizer APIs), so there are no insert/update policies.
drop policy if exists "Public reads scheduled departures" on public.event_departures;
create policy "Public reads scheduled departures" on public.event_departures for select
  using (
    status = 'scheduled' and exists (
      select 1 from public.events e
      where e.id = event_departures.event_id and e.status = 'published' and e.deleted_at is null
    )
  );

drop policy if exists "Organizer reads own departures" on public.event_departures;
create policy "Organizer reads own departures" on public.event_departures for select
  using (public.is_admin() or exists (
    select 1 from public.events e
    where e.id = event_departures.event_id and e.organizer_id = auth.uid()));

-- 3. Departure reference on sales, holds and tickets --------------------------
alter table public.tickets add column if not exists departure_id uuid references public.event_departures(id);
alter table public.transactions add column if not exists departure_id uuid references public.event_departures(id);
alter table public.ticket_reservations add column if not exists departure_id uuid references public.event_departures(id);
create index if not exists tickets_departure_idx on public.tickets (departure_id) where departure_id is not null;
create index if not exists ticket_reservations_departure_idx on public.ticket_reservations (departure_id) where departure_id is not null;

-- 4. Refund requests (buyer requests and organizer-confirmed cancellations) ---
create table if not exists public.ticket_refund_requests (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.tickets(id) on delete cascade,
  event_id uuid not null references public.events(id) on delete cascade,
  departure_id uuid references public.event_departures(id) on delete set null,
  requested_by uuid references public.profiles(id) on delete set null,
  -- 'buyer' request, or 'departure_cancelled' (organizer cancelled the departure)
  source text not null default 'buyer' check (source in ('buyer', 'departure_cancelled')),
  status text not null default 'requested' check (status in ('requested', 'approved', 'declined')),
  amount numeric(10,2) not null default 0,
  reason text,
  decided_by uuid references public.profiles(id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists ticket_refund_one_open_idx
  on public.ticket_refund_requests (ticket_id) where status = 'requested';
create index if not exists ticket_refund_requests_event_idx on public.ticket_refund_requests (event_id, status);

alter table public.ticket_refund_requests enable row level security;

drop policy if exists "Buyer reads own refund requests" on public.ticket_refund_requests;
create policy "Buyer reads own refund requests" on public.ticket_refund_requests for select
  using (requested_by = auth.uid());

drop policy if exists "Organizer reads event refund requests" on public.ticket_refund_requests;
create policy "Organizer reads event refund requests" on public.ticket_refund_requests for select
  using (public.is_admin() or exists (
    select 1 from public.events e
    where e.id = ticket_refund_requests.event_id and e.organizer_id = auth.uid()));

-- 5. Website plans -------------------------------------------------------------
alter table public.event_sites add column if not exists plan text not null default 'event';
alter table public.event_sites add column if not exists entitlement_until timestamptz;
alter table public.event_sites add column if not exists last_payment_reference text;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'event_sites_plan_check') then
    alter table public.event_sites add constraint event_sites_plan_check check (plan in ('event', 'recurring'));
  end if;
end $$;

do $$ begin
  if to_regclass('public.system_configurations') is not null then
    insert into public.system_configurations (key, value)
    select 'event_site_recurring_price', '{"amount": 150000}'::jsonb
    where not exists (select 1 from public.system_configurations where key = 'event_site_recurring_price');
  end if;
end $$;

-- 6. Inventory per departure ---------------------------------------------------
-- The 5-argument version is replaced by a 6-argument version. Keeping both would
-- make named calls ambiguous. Event-level behaviour is unchanged when
-- p_departure_id is null.
drop function if exists public.reserve_ticket_inventory(uuid, text, integer, text, integer);

create or replace function public.reserve_ticket_inventory(
  p_event_id uuid, p_ticket_type_name text, p_quantity integer,
  p_reference text, p_ttl_minutes integer default 15, p_departure_id uuid default null
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_tier jsonb;
  v_capacity integer;
  v_taken integer;
begin
  if p_quantity is null or p_quantity < 1 then
    return jsonb_build_object('success', false, 'error', 'Invalid quantity');
  end if;

  if p_departure_id is not null then
    perform pg_advisory_xact_lock(hashtextextended('departure:' || p_departure_id::text, 0));
    select t into v_tier
    from public.event_departures d, jsonb_array_elements(d.tiers) t
    where d.id = p_departure_id and d.event_id = p_event_id and d.status = 'scheduled'
      and t->>'name' = p_ticket_type_name
    limit 1;
  else
    perform pg_advisory_xact_lock(hashtextextended('inventory:' || p_event_id::text, 0));
    select t into v_tier
    from public.events e, jsonb_array_elements(e.ticket_types) t
    where e.id = p_event_id and t->>'name' = p_ticket_type_name
    limit 1;
  end if;

  if v_tier is null then
    return jsonb_build_object('success', false, 'error', 'Tier not found');
  end if;

  v_capacity := nullif(v_tier->>'capacity', '')::numeric::integer;
  if coalesce(v_capacity, 0) > 0 then
    v_taken :=
      (select count(*) from public.tickets
        where event_id = p_event_id and status in ('active', 'used')
          and coalesce(registration_status, 'approved') = 'approved'
          and ticket_type->>'name' = p_ticket_type_name
          and departure_id is not distinct from p_departure_id)
      + (select coalesce(sum(quantity), 0) from public.ticket_reservations
          where event_id = p_event_id and ticket_type_name = p_ticket_type_name
            and status = 'reserved' and reference <> p_reference and expires_at > now()
            and departure_id is not distinct from p_departure_id)
      + case when p_departure_id is null
          then coalesce(public.flexpay_reserved_count(p_event_id, p_ticket_type_name), 0)
               + (select coalesce(sum(quantity - claimed), 0) from public.ticket_sponsorships
                   where event_id = p_event_id and tier_name = p_ticket_type_name and status = 'active')
          else 0 end;
    if v_capacity - v_taken < p_quantity then
      return jsonb_build_object('success', false, 'error', 'Not enough tickets left',
                                'available', greatest(0, v_capacity - v_taken));
    end if;
  end if;

  insert into public.ticket_reservations (event_id, ticket_type_name, quantity, reference, expires_at, departure_id)
  values (p_event_id, p_ticket_type_name, p_quantity, p_reference,
          now() + make_interval(mins => p_ttl_minutes), p_departure_id)
  on conflict (reference) do update
    set quantity = excluded.quantity, expires_at = excluded.expires_at, status = 'reserved',
        departure_id = excluded.departure_id;
  return jsonb_build_object('success', true);
end; $$;

do $$
declare f text;
begin
  foreach f in array array[
    'public.reserve_ticket_inventory(uuid, text, integer, text, integer, uuid)'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

notify pgrst, 'reload schema';
