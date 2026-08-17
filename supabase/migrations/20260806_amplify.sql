-- ============================================================================
-- Asikko Amplify — «Promote Events. Earn Rewards.»
--
-- Phase A foundation: the shared backbone for a product-agnostic affiliate /
-- referral platform. Campaigns are keyed by (subject_type, subject_id) so the
-- same engine can later back vendors, venues, products, etc. For now
-- subject_type='event_ticket' and subject_id=event_id.
--
-- Conventions (mirrors 20260805_pulse.sql):
--   * Idempotent: create ... if not exists / add column if not exists /
--     create index if not exists / drop policy if exists then create policy.
--   * RLS enabled on every new table.
--   * Owner policies use auth.uid(); admin policies use public.is_admin()
--     (SECURITY DEFINER, already exists). Never gate on user_metadata.
--   * Helper functions are SECURITY DEFINER STABLE so public/anon paths and
--     attribution can read irrespective of RLS.
--
-- Conversion lifecycle (status enum on referral_conversions):
--   pending   — recorded at purchase time, event has not ended yet.
--   approved  — settled (event ended), commission is withdrawable.
--   cancelled — terminal: refund or fraud rejection.
--   flagged   — fraud suspicion, awaiting admin review.
-- Commission is computed on TICKET VALUE ONLY (never platform fees); callers
-- thread the ticket value into the engine.
--
-- NOTE on settlement: the pending -> approved transition (at event end) is
-- performed by a cron in Phase B via
-- public.settleEndedCampaignConversions() equivalent engine call
-- (src/lib/referrals/engine.ts -> settleEndedCampaignConversions). This
-- migration only provides the schema + read helpers.
--
-- NOTE on KYC + withdrawals: affiliate payouts REUSE the existing withdrawals
-- table via the new `kind` discriminator ('organizer_sale' | 'affiliate').
-- When kind='affiliate', withdrawals.vendor_id holds the affiliate profile id.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. referral_campaigns — a per-subject affiliate program (public marketplace)
-- ---------------------------------------------------------------------------
create table if not exists public.referral_campaigns (
  id uuid primary key default gen_random_uuid(),
  subject_type text not null default 'event_ticket',
  subject_id uuid not null,                                  -- the event id (for event_ticket)
  organizer_id uuid not null references public.profiles(id) on delete cascade,
  commission_type text not null check (commission_type in ('percentage','fixed')),
  commission_value numeric(10,2) not null check (commission_value >= 0),
  status text not null default 'active' check (status in ('active','paused','ended')),
  terms text,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique (subject_type, subject_id)
);

create index if not exists idx_referral_campaigns_subject
  on public.referral_campaigns (subject_type, subject_id);
create index if not exists idx_referral_campaigns_organizer
  on public.referral_campaigns (organizer_id);

alter table public.referral_campaigns enable row level security;

-- Active campaigns are public (the marketplace is public; anon may browse).
drop policy if exists "Active campaigns are public" on public.referral_campaigns;
create policy "Active campaigns are public" on public.referral_campaigns
  for select using (status = 'active');

-- The owning organizer has full access to their own campaigns (any status).
drop policy if exists "Organizer manages own campaigns" on public.referral_campaigns;
create policy "Organizer manages own campaigns" on public.referral_campaigns
  for all using (auth.uid() = organizer_id) with check (auth.uid() = organizer_id);

drop policy if exists "Admins manage all campaigns" on public.referral_campaigns;
create policy "Admins manage all campaigns" on public.referral_campaigns
  for all using (public.is_admin());

-- ---------------------------------------------------------------------------
-- 2. campaign_affiliates — an affiliate joined a campaign (gets ref + promo code)
-- ---------------------------------------------------------------------------
create table if not exists public.campaign_affiliates (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.referral_campaigns(id) on delete cascade,
  affiliate_id uuid not null references public.profiles(id) on delete cascade,
  ref_code text not null unique,
  promo_code text not null unique,
  status text not null default 'active' check (status in ('active','removed')),
  joined_via text default 'self' check (joined_via in ('self','invite')),
  created_at timestamptz default now(),
  unique (campaign_id, affiliate_id)
);

create index if not exists idx_campaign_affiliates_campaign
  on public.campaign_affiliates (campaign_id);
create index if not exists idx_campaign_affiliates_affiliate
  on public.campaign_affiliates (affiliate_id);
create index if not exists idx_campaign_affiliates_ref_code
  on public.campaign_affiliates (ref_code);
create index if not exists idx_campaign_affiliates_promo_code
  on public.campaign_affiliates (promo_code);

alter table public.campaign_affiliates enable row level security;

-- The affiliate may read / insert / update their own membership rows.
drop policy if exists "Affiliate reads own membership" on public.campaign_affiliates;
create policy "Affiliate reads own membership" on public.campaign_affiliates
  for select using (auth.uid() = affiliate_id);

drop policy if exists "Affiliate inserts own membership" on public.campaign_affiliates;
create policy "Affiliate inserts own membership" on public.campaign_affiliates
  for insert with check (auth.uid() = affiliate_id);

drop policy if exists "Affiliate updates own membership" on public.campaign_affiliates;
create policy "Affiliate updates own membership" on public.campaign_affiliates
  for update using (auth.uid() = affiliate_id) with check (auth.uid() = affiliate_id);

-- The campaign's organizer may read the affiliates on their campaigns.
drop policy if exists "Organizer reads campaign affiliates" on public.campaign_affiliates;
create policy "Organizer reads campaign affiliates" on public.campaign_affiliates
  for select using (
    exists (
      select 1 from public.referral_campaigns c
      where c.id = campaign_affiliates.campaign_id
        and c.organizer_id = auth.uid()
    )
  );

drop policy if exists "Admins manage all campaign affiliates" on public.campaign_affiliates;
create policy "Admins manage all campaign affiliates" on public.campaign_affiliates
  for all using (public.is_admin());

-- Public read of a single membership by code is done server-side (service role)
-- via the helper below — we deliberately do NOT open a broad public select.
-- affiliate_by_code: resolve a membership by either ref_code or promo_code.
create or replace function public.affiliate_by_code(p_code text)
returns table (
  campaign_affiliate_id uuid,
  campaign_id uuid,
  affiliate_id uuid
) as $$
  select ca.id, ca.campaign_id, ca.affiliate_id
  from public.campaign_affiliates ca
  where ca.status = 'active'
    and (ca.ref_code = p_code or ca.promo_code = p_code)
  limit 1;
$$ language sql security definer stable;

grant execute on function public.affiliate_by_code(text) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3. referral_clicks — attribution clicks on an affiliate's ref link (anon insert)
-- ---------------------------------------------------------------------------
create table if not exists public.referral_clicks (
  id uuid primary key default gen_random_uuid(),
  campaign_affiliate_id uuid references public.campaign_affiliates(id) on delete cascade,
  ref_code text,
  visitor_hash text,
  ip_hash text,
  user_agent text,
  created_at timestamptz default now()
);

create index if not exists idx_referral_clicks_ca_created
  on public.referral_clicks (campaign_affiliate_id, created_at desc);
create index if not exists idx_referral_clicks_ref_code
  on public.referral_clicks (ref_code);

alter table public.referral_clicks enable row level security;

-- Inserts are permissive (anonymous click tracking, like event_views).
drop policy if exists "Anyone can record a referral click" on public.referral_clicks;
create policy "Anyone can record a referral click" on public.referral_clicks
  for insert with check (true);

-- Reads: the owning affiliate + the campaign's organizer + admins.
drop policy if exists "Affiliate reads own clicks" on public.referral_clicks;
create policy "Affiliate reads own clicks" on public.referral_clicks
  for select using (
    exists (
      select 1 from public.campaign_affiliates ca
      where ca.id = referral_clicks.campaign_affiliate_id
        and ca.affiliate_id = auth.uid()
    )
  );

drop policy if exists "Organizer reads campaign clicks" on public.referral_clicks;
create policy "Organizer reads campaign clicks" on public.referral_clicks
  for select using (
    exists (
      select 1
      from public.campaign_affiliates ca
      join public.referral_campaigns c on c.id = ca.campaign_id
      where ca.id = referral_clicks.campaign_affiliate_id
        and c.organizer_id = auth.uid()
    )
  );

drop policy if exists "Admins manage all referral clicks" on public.referral_clicks;
create policy "Admins manage all referral clicks" on public.referral_clicks
  for all using (public.is_admin());

-- ---------------------------------------------------------------------------
-- 4. referral_conversions — a recorded sale attributed to an affiliate
-- ---------------------------------------------------------------------------
create table if not exists public.referral_conversions (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.referral_campaigns(id) on delete cascade,
  campaign_affiliate_id uuid not null references public.campaign_affiliates(id) on delete cascade,
  affiliate_id uuid not null references public.profiles(id) on delete cascade,
  transaction_id uuid references public.transactions(id) on delete set null,
  buyer_id uuid references public.profiles(id) on delete set null,
  ticket_value numeric(10,2) not null default 0,
  quantity int not null default 1,
  commission numeric(10,2) not null default 0,
  status text not null default 'pending'
    check (status in ('pending','approved','cancelled','flagged')),
  flag_reason text,
  event_end timestamptz,
  created_at timestamptz default now(),
  approved_at timestamptz
);

-- Idempotency for webhook redelivery: a transaction may attribute at most one
-- conversion. A PARTIAL unique index lets transaction_id be null (manual /
-- legacy rows) without colliding.
create unique index if not exists uq_referral_conversions_transaction
  on public.referral_conversions (transaction_id)
  where transaction_id is not null;

create index if not exists idx_referral_conversions_affiliate
  on public.referral_conversions (affiliate_id);
create index if not exists idx_referral_conversions_campaign
  on public.referral_conversions (campaign_id);
create index if not exists idx_referral_conversions_status
  on public.referral_conversions (status);

alter table public.referral_conversions enable row level security;

-- The affiliate may read their own conversions.
drop policy if exists "Affiliate reads own conversions" on public.referral_conversions;
create policy "Affiliate reads own conversions" on public.referral_conversions
  for select using (auth.uid() = affiliate_id);

-- The campaign's organizer may read conversions on their campaigns.
drop policy if exists "Organizer reads campaign conversions" on public.referral_conversions;
create policy "Organizer reads campaign conversions" on public.referral_conversions
  for select using (
    exists (
      select 1 from public.referral_campaigns c
      where c.id = referral_conversions.campaign_id
        and c.organizer_id = auth.uid()
    )
  );

drop policy if exists "Admins manage all conversions" on public.referral_conversions;
create policy "Admins manage all conversions" on public.referral_conversions
  for all using (public.is_admin());

-- No public insert/update policy: conversions are written by the service role
-- only (engine in webhook / cron paths).

-- ---------------------------------------------------------------------------
-- 5. affiliate_invitations — an organizer invites someone to a campaign
-- ---------------------------------------------------------------------------
create table if not exists public.affiliate_invitations (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.referral_campaigns(id) on delete cascade,
  organizer_id uuid not null references public.profiles(id) on delete cascade,
  name text,
  email text not null,
  token text not null unique,
  status text not null default 'pending' check (status in ('pending','accepted','expired')),
  accepted_by uuid references public.profiles(id),
  created_at timestamptz default now()
);

create index if not exists idx_affiliate_invitations_campaign
  on public.affiliate_invitations (campaign_id);
create index if not exists idx_affiliate_invitations_email
  on public.affiliate_invitations (email);
create index if not exists idx_affiliate_invitations_token
  on public.affiliate_invitations (token);

alter table public.affiliate_invitations enable row level security;

-- The inviting organizer manages their own invitations.
drop policy if exists "Organizer manages own invitations" on public.affiliate_invitations;
create policy "Organizer manages own invitations" on public.affiliate_invitations
  for all using (auth.uid() = organizer_id) with check (auth.uid() = organizer_id);

drop policy if exists "Admins manage all invitations" on public.affiliate_invitations;
create policy "Admins manage all invitations" on public.affiliate_invitations
  for all using (public.is_admin());

-- Acceptance (token -> accepted) is performed server-side via the service role.

-- ---------------------------------------------------------------------------
-- 6. Extend withdrawals — reuse the table for affiliate payouts
-- ---------------------------------------------------------------------------
alter table public.withdrawals
  add column if not exists kind text not null default 'organizer_sale';
-- values: 'organizer_sale' | 'affiliate' (affiliate => vendor_id is the affiliate profile id)

create index if not exists idx_withdrawals_vendor_kind
  on public.withdrawals (vendor_id, kind);

-- ---------------------------------------------------------------------------
-- Helper functions (SECURITY DEFINER STABLE) — balances + counts under RLS.
-- ---------------------------------------------------------------------------

-- An affiliate's withdrawable balance: approved commission minus any
-- pending/approved affiliate withdrawals. Floored at 0.
create or replace function public.affiliate_withdrawable_balance(p_affiliate_id uuid)
returns numeric as $$
  select greatest(
    0,
    coalesce((
      select sum(rc.commission)
      from public.referral_conversions rc
      where rc.affiliate_id = p_affiliate_id
        and rc.status = 'approved'
    ), 0)
    -
    coalesce((
      select sum(w.amount)
      from public.withdrawals w
      where w.vendor_id = p_affiliate_id
        and w.kind = 'affiliate'
        and w.status in ('pending','approved')
    ), 0)
  )::numeric;
$$ language sql security definer stable;

-- Count of active affiliates on a campaign.
create or replace function public.campaign_affiliate_count(p_campaign_id uuid)
returns integer as $$
  select coalesce(count(*), 0)::int
  from public.campaign_affiliates
  where campaign_id = p_campaign_id
    and status = 'active';
$$ language sql security definer stable;

grant execute on function public.affiliate_withdrawable_balance(uuid) to anon, authenticated, service_role;
grant execute on function public.campaign_affiliate_count(uuid) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Make PostgREST pick up the new tables + functions immediately.
-- ---------------------------------------------------------------------------
notify pgrst, 'reload schema';
