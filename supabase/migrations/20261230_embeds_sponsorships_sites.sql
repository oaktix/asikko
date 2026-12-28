-- ============================================================================
-- Website embeds, sponsored tickets and paid event websites. Safe to re-run.
-- Run AFTER 20261228_security_hardening.sql.
-- All writes go through the server, so organizers can't unlock paid features.
-- ============================================================================

-- ── 1. Embeds ───────────────────────────────────────────────────────────────
create table if not exists public.event_embeds (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  origins text[] not null check (cardinality(origins) between 1 and 5),
  page_url text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists idx_event_embeds_event on public.event_embeds (event_id);
alter table public.event_embeds enable row level security;
drop policy if exists "Organizer reads own embeds" on public.event_embeds;
create policy "Organizer reads own embeds" on public.event_embeds for select
  using (public.is_admin() or exists (
    select 1 from public.events e where e.id = event_embeds.event_id and e.organizer_id = auth.uid()));

alter table public.transactions
  add column if not exists source_embed_id uuid references public.event_embeds(id) on delete set null;
create index if not exists idx_transactions_source_embed
  on public.transactions (source_embed_id) where source_embed_id is not null;

-- Which websites may frame an embed. Middleware reads this with the public key.
create or replace function public.embed_origins(p_id uuid)
returns text[] language sql stable security definer set search_path = public as $$
  select m.origins from public.event_embeds m join public.events e on e.id = m.event_id
  where m.id = p_id and m.active and e.deleted_at is null;
$$;
revoke all on function public.embed_origins(uuid) from public;
grant execute on function public.embed_origins(uuid) to anon, authenticated, service_role;

-- ── 2. Sponsored tickets ────────────────────────────────────────────────────
create table if not exists public.ticket_sponsorships (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  sponsor_id uuid not null references public.profiles(id) on delete cascade,
  sponsor_name text not null check (char_length(sponsor_name) between 1 and 80),
  message text check (char_length(message) <= 300),
  slug text not null unique,
  tier_name text not null,
  quantity integer not null check (quantity between 1 and 500),
  claimed integer not null default 0 check (claimed >= 0 and claimed <= quantity),
  status text not null default 'pending' check (status in ('pending', 'active', 'cancelled')),
  reference text not null unique,
  order_id uuid references public.orders(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists idx_sponsorships_event on public.ticket_sponsorships (event_id, tier_name, status);
create index if not exists idx_sponsorships_sponsor on public.ticket_sponsorships (sponsor_id);

create table if not exists public.sponsorship_claims (
  id uuid primary key default gen_random_uuid(),
  sponsorship_id uuid not null references public.ticket_sponsorships(id) on delete cascade,
  email text not null,
  name text not null,
  ticket_id uuid references public.tickets(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (sponsorship_id, email)
);
alter table public.ticket_sponsorships enable row level security;
alter table public.sponsorship_claims enable row level security;

drop policy if exists "Sponsor and organizer read sponsorships" on public.ticket_sponsorships;
create policy "Sponsor and organizer read sponsorships" on public.ticket_sponsorships for select
  using (sponsor_id = auth.uid() or public.is_admin() or exists (
    select 1 from public.events e where e.id = ticket_sponsorships.event_id and e.organizer_id = auth.uid()));

-- Take one seat. Locks the row, so the last seat can't be claimed twice.
create or replace function public.claim_sponsored_seat(p_slug text, p_email text, p_name text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  s public.ticket_sponsorships;
  v_claim uuid;
begin
  select * into s from public.ticket_sponsorships where slug = p_slug for update;
  if not found or s.status <> 'active' then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if not exists (select 1 from public.events e where e.id = s.event_id
                 and e.status = 'published' and e.deleted_at is null and e.start_date > now()) then
    return jsonb_build_object('error', 'ENDED');
  end if;
  if exists (select 1 from public.sponsorship_claims where sponsorship_id = s.id and email = lower(p_email)) then
    return jsonb_build_object('error', 'ALREADY_CLAIMED');
  end if;
  if s.claimed >= s.quantity then return jsonb_build_object('error', 'ALL_CLAIMED'); end if;

  insert into public.sponsorship_claims (sponsorship_id, email, name)
  values (s.id, lower(p_email), p_name) returning id into v_claim;
  update public.ticket_sponsorships set claimed = claimed + 1 where id = s.id;
  return jsonb_build_object('claim_id', v_claim, 'sponsorship_id', s.id, 'event_id', s.event_id,
                            'tier_name', s.tier_name, 'order_id', s.order_id);
end; $$;

-- Give the seat back when the ticket couldn't be created.
create or replace function public.release_sponsored_seat(p_claim_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_sponsorship uuid;
begin
  delete from public.sponsorship_claims where id = p_claim_id and ticket_id is null
  returning sponsorship_id into v_sponsorship;
  if v_sponsorship is not null then
    update public.ticket_sponsorships set claimed = greatest(0, claimed - 1) where id = v_sponsorship;
  end if;
end; $$;

-- Availability now also counts paid sponsored seats nobody has claimed yet.
create or replace function public.reserve_ticket_inventory(
  p_event_id uuid, p_ticket_type_name text, p_quantity integer,
  p_reference text, p_ttl_minutes integer default 15
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_tier jsonb;
  v_capacity integer;
  v_taken integer;
begin
  if p_quantity is null or p_quantity < 1 then
    return jsonb_build_object('success', false, 'error', 'Invalid quantity');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('inventory:' || p_event_id::text, 0));

  select t into v_tier from public.events e, jsonb_array_elements(e.ticket_types) t
  where e.id = p_event_id and t->>'name' = p_ticket_type_name limit 1;
  if v_tier is null then
    return jsonb_build_object('success', false, 'error', 'Tier not found');
  end if;

  v_capacity := nullif(v_tier->>'capacity', '')::numeric::integer;
  if coalesce(v_capacity, 0) > 0 then
    v_taken :=
      (select count(*) from public.tickets
        where event_id = p_event_id and status in ('active', 'used')
          and coalesce(registration_status, 'approved') = 'approved'
          and ticket_type->>'name' = p_ticket_type_name)
      + (select coalesce(sum(quantity), 0) from public.ticket_reservations
          where event_id = p_event_id and ticket_type_name = p_ticket_type_name
            and status = 'reserved' and reference <> p_reference and expires_at > now())
      + coalesce(public.flexpay_reserved_count(p_event_id, p_ticket_type_name), 0)
      + (select coalesce(sum(quantity - claimed), 0) from public.ticket_sponsorships
          where event_id = p_event_id and tier_name = p_ticket_type_name and status = 'active');
    if v_capacity - v_taken < p_quantity then
      return jsonb_build_object('success', false, 'error', 'Not enough tickets left',
                                'available', greatest(0, v_capacity - v_taken));
    end if;
  end if;

  insert into public.ticket_reservations (event_id, ticket_type_name, quantity, reference, expires_at)
  values (p_event_id, p_ticket_type_name, p_quantity, p_reference, now() + make_interval(mins => p_ttl_minutes))
  on conflict (reference) do update
    set quantity = excluded.quantity, expires_at = excluded.expires_at, status = 'reserved';
  return jsonb_build_object('success', true);
end; $$;

-- ── 3. Event websites ───────────────────────────────────────────────────────
create table if not exists public.event_sites (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null unique references public.events(id) on delete cascade,
  subdomain text not null unique check (subdomain ~ '^[a-z0-9]([a-z0-9-]{1,48}[a-z0-9])$'),
  paid_at timestamptz,
  draft jsonb not null default '{}'::jsonb,
  published jsonb,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.event_sites enable row level security;
drop policy if exists "Organizer reads own site" on public.event_sites;
create policy "Organizer reads own site" on public.event_sites for select
  using (public.is_admin() or exists (
    select 1 from public.events e where e.id = event_sites.event_id and e.organizer_id = auth.uid()));

do $$ begin
  if to_regclass('public.system_configurations') is not null then
    insert into public.system_configurations (key, value)
    select 'event_site_price', '{"amount": 30000}'::jsonb
    where not exists (select 1 from public.system_configurations where key = 'event_site_price');
  end if;
end $$;

-- ── 4. Server-only functions ────────────────────────────────────────────────
do $$
declare f text;
begin
  foreach f in array array[
    'public.claim_sponsored_seat(text, text, text)',
    'public.release_sponsored_seat(uuid)',
    'public.reserve_ticket_inventory(uuid, text, integer, text, integer)'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

notify pgrst, 'reload schema';
