-- ============================================================================
-- Group Ticketing — "Buy as a group" for paid events.
--
-- Flow: an initiator creates a group order (2–20 tickets, one ticket tier),
-- members are invited by email with their share amount, each member pays their
-- own share via the standard Transactpay checkout (the transaction carries
-- group_order_member_id in metadata), and when ALL members have paid the group
-- auto-completes → a normal `orders` row + per-member tickets are issued.
--
-- Groups that haven't fully paid within 24h are auto-cancelled by the
-- group-orders cron (payment references already captured remain refundable).
-- ============================================================================

-- Group order — one row per group purchase.
create table if not exists public.group_orders (
  id uuid primary key default gen_random_uuid(),
  event_id uuid references public.events(id) on delete cascade not null,
  ticket_type text not null,
  quantity int not null check (quantity between 2 and 20),
  total_amount numeric(10,2) not null,
  organizer_id uuid references public.profiles(id) on delete set null not null,
  status text not null default 'pending'
    check (status in ('pending','partial','complete','cancelled','expired')),
  split_mode text not null default 'equal'
    check (split_mode in ('equal','custom')),
  invite_token text unique not null default encode(gen_random_bytes(16), 'hex'),
  expires_at timestamptz not null default now() + interval '24 hours',
  order_id uuid references public.orders(id) on delete set null,
  created_at timestamptz default now()
);

create index if not exists idx_group_orders_event on public.group_orders (event_id);
create index if not exists idx_group_orders_organizer on public.group_orders (organizer_id);
create index if not exists idx_group_orders_status on public.group_orders (status);
create index if not exists idx_group_orders_invite on public.group_orders (invite_token);

-- One row per invited member.
create table if not exists public.group_order_members (
  id uuid primary key default gen_random_uuid(),
  group_order_id uuid references public.group_orders(id) on delete cascade not null,
  user_id uuid references public.profiles(id) on delete set null,
  email text not null,
  share_amount numeric(10,2) not null,
  status text not null default 'invited'
    check (status in ('invited','paid','declined','expired')),
  payment_reference text,
  paid_at timestamptz,
  ticket_id uuid references public.tickets(id) on delete set null,
  created_at timestamptz default now(),
  unique (group_order_id, email)
);

create index if not exists idx_group_order_members_group on public.group_order_members (group_order_id);
create index if not exists idx_group_order_members_status on public.group_order_members (status);
create index if not exists idx_group_order_members_payment on public.group_order_members (payment_reference) where payment_reference is not null;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.group_orders enable row level security;
alter table public.group_order_members enable row level security;

-- Group orders: initiator sees their own; event organizers see their events' groups.
drop policy if exists "Initiator reads own group orders" on public.group_orders;
create policy "Initiator reads own group orders"
  on public.group_orders
  for select
  using (auth.uid() = organizer_id);

drop policy if exists "Event organizer reads group orders" on public.group_orders;
create policy "Event organizer reads group orders"
  on public.group_orders
  for select
  using (
    exists (
      select 1 from public.events e
      where e.id = group_orders.event_id and e.organizer_id = auth.uid()
    )
  );

-- Initiator creates a group order.
drop policy if exists "Initiator creates group orders" on public.group_orders;
create policy "Initiator creates group orders"
  on public.group_orders
  for insert
  with check (auth.uid() = organizer_id);

drop policy if exists "Admins manage group orders" on public.group_orders;
create policy "Admins manage group orders"
  on public.group_orders
  for all
  using (public.is_admin());

-- Members: a member can read their own row (matched by email) and the parent
-- group order. Emails are private; we expose the group via the invite token in
-- the API layer, but also allow the member's own row to be read when signed in.
drop policy if exists "Members read own group rows" on public.group_order_members;
create policy "Members read own group rows"
  on public.group_order_members
  for select
  using (auth.uid() = user_id);

drop policy if exists "Initiator reads own group members" on public.group_order_members;
create policy "Initiator reads own group members"
  on public.group_order_members
  for select
  using (
    exists (
      select 1 from public.group_orders g
      where g.id = group_order_members.group_order_id
        and g.organizer_id = auth.uid()
    )
  );

drop policy if exists "Event organizer reads group members" on public.group_order_members;
create policy "Event organizer reads group members"
  on public.group_order_members
  for select
  using (
    exists (
      select 1 from public.group_orders g
      join public.events e on e.id = g.event_id
      where g.id = group_order_members.group_order_id
        and e.organizer_id = auth.uid()
    )
  );

drop policy if exists "Admins manage group members" on public.group_order_members;
create policy "Admins manage group members"
  on public.group_order_members
  for all
  using (public.is_admin());

-- ---------------------------------------------------------------------------
-- Helper: count paid members for a group order (used by the API to detect
-- completion). SECURITY DEFINER for server-side use.
-- ---------------------------------------------------------------------------
create or replace function public.group_order_paid_count(p_group_order_id uuid)
returns integer as $$
  select count(*)::int
  from public.group_order_members
  where group_order_id = p_group_order_id and status = 'paid';
$$ language sql security definer stable;