-- ============================================================================
-- Multi-Ticket Orders, Ticket Ownership & Order Management (issue #8)
-- ============================================================================
-- Introduces an Order (the payment) -> Tickets (each with its own holder + QR)
-- model as the permanent foundation for all purchases. Backward-compatible:
-- existing tickets keep working (holder_id null => treat buyer as holder), and a
-- one-time backfill (run separately) wraps existing purchases in single orders.
-- Idempotent throughout. Depends on public.is_admin() (20260627_rbac_role_hardening).
-- ============================================================================

-- ── orders ──────────────────────────────────────────────────────────────────
create table if not exists public.orders (
  id uuid primary key default uuid_generate_v4(),
  order_number text unique not null,
  purchaser_id uuid references public.profiles(id) on delete set null,
  event_id uuid references public.events(id) on delete set null,
  status text not null default 'pending'
    check (status in ('pending','paid','failed','refunded','partially_refunded')),
  settlement_status text not null default 'immediate'
    check (settlement_status in ('immediate','held','released')),
  subtotal numeric(10,2) not null default 0,
  discount_amount numeric(10,2) not null default 0,
  platform_fee numeric(10,2) not null default 0,
  total numeric(10,2) not null default 0,
  vendor_net numeric(10,2) not null default 0,
  quantity int not null default 1,
  coupon_code text,
  payment_plan_id uuid references public.payment_plans(id) on delete set null,
  reference text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_orders_purchaser on public.orders (purchaser_id);
create index if not exists idx_orders_event on public.orders (event_id);
create index if not exists idx_orders_payment_plan on public.orders (payment_plan_id);
create index if not exists idx_orders_reference on public.orders (reference);

alter table public.orders enable row level security;

drop policy if exists "Purchaser reads own orders" on public.orders;
create policy "Purchaser reads own orders" on public.orders
  for select using (auth.uid() = purchaser_id);

drop policy if exists "Organizer reads own-event orders" on public.orders;
create policy "Organizer reads own-event orders" on public.orders
  for select using (
    exists (
      select 1 from public.events e
      where e.id = orders.event_id and e.organizer_id = auth.uid()
    )
  );

drop policy if exists "Admins manage all orders" on public.orders;
create policy "Admins manage all orders" on public.orders
  for all using (public.is_admin());

-- ── order number generator: ASK-{year}-{000123} ─────────────────────────────
create sequence if not exists public.orders_number_seq;

create or replace function public.next_order_number()
returns text
language sql
security definer
set search_path = public
as $$
  select 'ASK-' || to_char(now(), 'YYYY') || '-' ||
         lpad(nextval('public.orders_number_seq')::text, 6, '0');
$$;

revoke all on function public.next_order_number() from public;
grant execute on function public.next_order_number() to authenticated, service_role;

-- ── tickets: holder split + order link + display ref + registration ─────────
alter table public.tickets add column if not exists order_id uuid references public.orders(id) on delete set null;
alter table public.tickets add column if not exists holder_id uuid references public.profiles(id) on delete set null;
alter table public.tickets add column if not exists holder_name text;
alter table public.tickets add column if not exists holder_email text;
alter table public.tickets add column if not exists ticket_ref text;
alter table public.tickets add column if not exists registration jsonb not null default '{}'::jsonb;

create unique index if not exists uq_tickets_ticket_ref on public.tickets (ticket_ref) where ticket_ref is not null;
create index if not exists idx_tickets_order on public.tickets (order_id);
create index if not exists idx_tickets_holder on public.tickets (holder_id);

-- Holders may read tickets assigned to them (in addition to buyer/vendor/staff
-- policies already defined in the base schema). holder_id null => legacy ticket,
-- still covered by the existing buyer policy.
drop policy if exists "Holder reads assigned tickets" on public.tickets;
create policy "Holder reads assigned tickets" on public.tickets
  for select using (auth.uid() = holder_id);

-- ── transactions: link to its order ─────────────────────────────────────────
alter table public.transactions add column if not exists order_id uuid references public.orders(id) on delete set null;
create index if not exists idx_transactions_order on public.transactions (order_id);

-- ── ticket_transfers: holder-initiated transfer with accept + history ───────
create table if not exists public.ticket_transfers (
  id uuid primary key default uuid_generate_v4(),
  ticket_id uuid not null references public.tickets(id) on delete cascade,
  from_holder_id uuid references public.profiles(id) on delete set null,
  to_holder_id uuid references public.profiles(id) on delete set null,
  to_name text,
  to_email text not null,
  status text not null default 'pending'
    check (status in ('pending','accepted','declined','cancelled')),
  initiated_by uuid references public.profiles(id) on delete set null,
  token text unique,
  history jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  responded_at timestamptz
);

create index if not exists idx_ticket_transfers_ticket on public.ticket_transfers (ticket_id);
create index if not exists idx_ticket_transfers_to on public.ticket_transfers (to_holder_id);
create index if not exists idx_ticket_transfers_email on public.ticket_transfers (lower(to_email));

alter table public.ticket_transfers enable row level security;

drop policy if exists "Transfer parties read" on public.ticket_transfers;
create policy "Transfer parties read" on public.ticket_transfers
  for select using (
    auth.uid() = from_holder_id
    or auth.uid() = to_holder_id
    or auth.uid() = initiated_by
    or exists (
      select 1 from public.tickets t
      join public.events e on e.id = t.event_id
      where t.id = ticket_transfers.ticket_id and e.organizer_id = auth.uid()
    )
  );

drop policy if exists "Admins manage all transfers" on public.ticket_transfers;
create policy "Admins manage all transfers" on public.ticket_transfers
  for all using (public.is_admin());

-- ── events: order limits + configurable registration fields ─────────────────
alter table public.events add column if not exists order_min int not null default 1;
alter table public.events add column if not exists order_max int not null default 10;
-- registration_fields: array of { key, label, type, required, options? } collected per ticket.
alter table public.events add column if not exists registration_fields jsonb not null default '[]'::jsonb;
