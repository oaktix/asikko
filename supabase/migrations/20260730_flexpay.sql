-- ============================================================================
-- Asikko FlexPay — «Reserve Now. Pay Your Way.»
--
-- A reusable, product-agnostic installment payment-plan engine. Initially powers
-- event-ticket reservations, but the core tables carry NO ticket-specific FKs so
-- the same engine can later back vendor bookings, venue reservations, sponsorships,
-- merchandise, subscriptions, etc.
--
-- Money rules encoded here:
--   * A plan is reserved with a first payment >= 30% of the total.
--   * The remaining balance can be paid in any amount, any number of times, until
--     the plan's deadline (the event start time).
--   * Platform fees are split proportionally across every installment.
--   * Organizer revenue is HELD (escrow) per installment and only released to the
--     organizer wallet when the plan is fully paid OR the deadline passes. The
--     organizer sees held balances and is emailed when funds are released.
--   * At the deadline, incomplete plans expire: ticket cancelled, QR never issued,
--     money already paid is forfeited (and released to the organizer).
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. payment_plans — the generic engine record
-- ---------------------------------------------------------------------------
create table if not exists public.payment_plans (
  id uuid default uuid_generate_v4() primary key,
  user_id uuid references public.profiles(id) on delete cascade not null,      -- the payer (login required, no guests)
  beneficiary_id uuid references public.profiles(id) on delete set null,        -- who gets paid (organizer/vendor)
  subject_type text not null default 'event_ticket',                            -- 'event_ticket' (future: 'vendor_booking', ...)
  subject_id uuid not null,                                                      -- generic ref (e.g. event id); intentionally NOT a hard FK
  currency text not null default 'NGN',
  total_amount numeric(12,2) not null check (total_amount > 0),                  -- full price incl. platform fee portion
  platform_fee_total numeric(12,2) not null default 0.00,                        -- total platform fee across whole plan
  organizer_net_total numeric(12,2) not null default 0.00,                       -- total organizer revenue across whole plan
  amount_paid numeric(12,2) not null default 0.00,                               -- running sum of installments
  min_first_payment numeric(12,2) not null default 0.00,                         -- 30% of total
  status text not null default 'reserved'
    check (status in ('reserved','active_installment','fully_paid','ticket_issued','cancelled_incomplete','refunded')),
  deadline timestamptz not null,                                                 -- plan expires at this time (event start)
  terms_accepted_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  reminder_72h_sent_at timestamptz,
  reminder_24h_sent_at timestamptz,
  origin_reference text,                                                         -- gateway ref of the first payment; uniquely keys the plan (idempotent creation)
  metadata jsonb not null default '{}'::jsonb,                                   -- {ticket_type_name, quantity, event_slug, event_title, event_banner, ...}
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Defensive: ensure the column exists even if the table predates this addition.
alter table public.payment_plans add column if not exists origin_reference text;
create unique index if not exists idx_payment_plans_origin_reference
  on public.payment_plans (origin_reference) where origin_reference is not null;

create index if not exists idx_payment_plans_user on public.payment_plans (user_id);
create index if not exists idx_payment_plans_beneficiary on public.payment_plans (beneficiary_id);
create index if not exists idx_payment_plans_subject on public.payment_plans (subject_type, subject_id);
create index if not exists idx_payment_plans_status on public.payment_plans (status);
create index if not exists idx_payment_plans_deadline on public.payment_plans (deadline);

-- ---------------------------------------------------------------------------
-- 2. payment_plan_installments — one row per individual payment
-- ---------------------------------------------------------------------------
create table if not exists public.payment_plan_installments (
  id uuid default uuid_generate_v4() primary key,
  plan_id uuid references public.payment_plans(id) on delete cascade not null,
  amount numeric(12,2) not null check (amount > 0),
  platform_fee_portion numeric(12,2) not null default 0.00,                      -- proportional platform fee for this installment
  organizer_portion numeric(12,2) not null default 0.00,                         -- proportional organizer revenue for this installment
  transaction_id uuid references public.transactions(id) on delete set null,
  reference text,                                                                -- payment gateway reference
  gateway_response jsonb default '{}'::jsonb,
  settlement_status text not null default 'held' check (settlement_status in ('held','released')),
  released_at timestamptz,
  paid_at timestamptz default now(),
  created_at timestamptz default now()
);

create index if not exists idx_installments_plan on public.payment_plan_installments (plan_id);
create index if not exists idx_installments_settlement on public.payment_plan_installments (settlement_status);
create unique index if not exists idx_installments_reference on public.payment_plan_installments (reference) where reference is not null;

-- ---------------------------------------------------------------------------
-- 3. flexpay_refund_requests — manual, admin-processed refunds
-- ---------------------------------------------------------------------------
create table if not exists public.flexpay_refund_requests (
  id uuid default uuid_generate_v4() primary key,
  plan_id uuid references public.payment_plans(id) on delete cascade not null,
  user_id uuid references public.profiles(id) on delete cascade not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  amount_requested numeric(12,2) not null default 0.00,
  processing_fee numeric(12,2) not null default 0.00,
  amount_approved numeric(12,2),
  admin_notes text,
  refund_reference text,
  processed_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz default now(),
  processed_at timestamptz
);

create index if not exists idx_refund_requests_plan on public.flexpay_refund_requests (plan_id);
create index if not exists idx_refund_requests_user on public.flexpay_refund_requests (user_id);
create index if not exists idx_refund_requests_status on public.flexpay_refund_requests (status);

-- ---------------------------------------------------------------------------
-- 4. Column additions on existing tables
-- ---------------------------------------------------------------------------
-- Organizers can disable FlexPay per event; enabled by default platform-wide.
alter table public.events
  add column if not exists allow_flexpay boolean default true;

-- Link installment transactions to their plan, and track escrow settlement.
-- Normal (pay-in-full) purchases keep settlement_status = 'immediate' and behave exactly as before.
alter table public.transactions
  add column if not exists payment_plan_id uuid references public.payment_plans(id) on delete set null,
  add column if not exists settlement_status text default 'immediate'
    check (settlement_status in ('immediate','held','released'));

update public.transactions set settlement_status = 'immediate' where settlement_status is null;

create index if not exists idx_transactions_payment_plan on public.transactions (payment_plan_id);
create index if not exists idx_transactions_settlement on public.transactions (settlement_status);

-- ---------------------------------------------------------------------------
-- 5. Row Level Security
-- ---------------------------------------------------------------------------
alter table public.payment_plans enable row level security;
alter table public.payment_plan_installments enable row level security;
alter table public.flexpay_refund_requests enable row level security;

-- payment_plans: payer sees own; beneficiary (organizer) sees plans paying them; admins all.
-- All inserts/updates happen via the service role (webhook/cron/server actions), which bypasses RLS.
drop policy if exists "Payers view own plans" on public.payment_plans;
create policy "Payers view own plans" on public.payment_plans
  for select using (user_id = auth.uid());

drop policy if exists "Beneficiaries view their plans" on public.payment_plans;
create policy "Beneficiaries view their plans" on public.payment_plans
  for select using (beneficiary_id = auth.uid());

drop policy if exists "Admins manage all plans" on public.payment_plans;
create policy "Admins manage all plans" on public.payment_plans
  for all using (public.is_admin());

-- installments: visible to anyone who can see the parent plan; admins all.
drop policy if exists "View installments via plan" on public.payment_plan_installments;
create policy "View installments via plan" on public.payment_plan_installments
  for select using (
    exists (
      select 1 from public.payment_plans p
      where p.id = payment_plan_installments.plan_id
        and (p.user_id = auth.uid() or p.beneficiary_id = auth.uid())
    )
  );

drop policy if exists "Admins manage all installments" on public.payment_plan_installments;
create policy "Admins manage all installments" on public.payment_plan_installments
  for all using (public.is_admin());

-- refund requests: user sees & creates own; admins manage all.
drop policy if exists "Users view own refund requests" on public.flexpay_refund_requests;
create policy "Users view own refund requests" on public.flexpay_refund_requests
  for select using (user_id = auth.uid());

drop policy if exists "Users create own refund requests" on public.flexpay_refund_requests;
create policy "Users create own refund requests" on public.flexpay_refund_requests
  for insert with check (user_id = auth.uid());

drop policy if exists "Admins manage all refund requests" on public.flexpay_refund_requests;
create policy "Admins manage all refund requests" on public.flexpay_refund_requests
  for all using (public.is_admin());

-- ---------------------------------------------------------------------------
-- 6. Reserved-inventory helper
--    Counts ticket quantity tied up by in-progress FlexPay plans for an event/tier.
--    Excludes 'ticket_issued' (those have real rows in `tickets`, already counted by
--    the existing sold-count query) and terminal states. SECURITY DEFINER so the
--    public checkout path can read it irrespective of RLS.
-- ---------------------------------------------------------------------------
create or replace function public.flexpay_reserved_count(p_event_id uuid, p_ticket_type_name text)
returns integer as $$
  select coalesce(sum( greatest( coalesce((metadata->>'quantity')::int, 1), 0) ), 0)::int
  from public.payment_plans
  where subject_type = 'event_ticket'
    and subject_id = p_event_id
    and metadata->>'ticket_type_name' = p_ticket_type_name
    and status in ('reserved','active_installment','fully_paid');
$$ language sql security definer stable;

-- keep updated_at fresh on payment_plans
create or replace function public.flexpay_touch_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_payment_plans_updated_at on public.payment_plans;
create trigger trg_payment_plans_updated_at
  before update on public.payment_plans
  for each row execute procedure public.flexpay_touch_updated_at();
