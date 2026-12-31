-- ============================================================================
-- Bachs payments, funds that unlock when the event ends, website renewals and
-- job monitoring. Safe to re-run. Run BEFORE deploying the code that needs it.
-- ============================================================================

-- 1. Payments ----------------------------------------------------------------
alter table public.transactions add column if not exists provider text;
alter table public.transactions add column if not exists processing_fee numeric(10,2) not null default 0;
alter table public.transactions add column if not exists checkout_id text;
alter table public.transactions add column if not exists checkout_url text;
alter table public.transactions add column if not exists checkout_expires_at timestamptz;
-- Earliest moment this sale can be withdrawn. Null on sales made before Bachs,
-- which keep the rule they were sold under.
alter table public.transactions add column if not exists funds_unlock_at timestamptz;

-- Every webhook we accept, so failures can be seen and repeats are harmless.
create table if not exists public.payment_webhook_events (
  id text primary key,
  type text not null,
  reference text,
  checkout_id text,
  status text not null default 'received'
    check (status in ('received', 'processed', 'ignored', 'failed', 'needs_review', 'resolved')),
  detail text,
  attempts integer not null default 1,
  received_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists payment_webhook_events_status_idx on public.payment_webhook_events (status, received_at desc);
alter table public.payment_webhook_events enable row level security;
drop policy if exists "Admins read webhook events" on public.payment_webhook_events;
create policy "Admins read webhook events" on public.payment_webhook_events for select using (public.is_admin());

-- A checkout can expire and still be paid by a slow bank transfer, so 'failed'
-- must not count as already handled.
create or replace function public.claim_transaction_fulfillment(p_reference text)
returns text language plpgsql security definer set search_path = public as $$
declare v public.transactions;
begin
  select * into v from public.transactions where reference = p_reference for update;
  if not found then return 'missing'; end if;
  if v.fulfilled_at is not null then return 'done'; end if;
  if v.fulfillment_claimed_at is null then
    if v.status in ('success', 'refunded') then return 'done'; end if;
    update public.transactions set fulfillment_claimed_at = now() where id = v.id;
    return 'claimed';
  end if;
  if v.fulfillment_claimed_at > now() - interval '3 minutes' then return 'busy'; end if;
  update public.transactions set fulfillment_claimed_at = now() where id = v.id;
  return 'resumed';
end; $$;

-- 2. Funds unlock when the event ends or the trip departs ----------------------
-- Stamped at sale time, so moving the end date earlier later can't unlock money.
create or replace function public.stamp_funds_unlock()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.provider = 'bachs' and new.event_id is not null and new.funds_unlock_at is null then
    select coalesce(d.departs_at, e.end_date, e.start_date) into new.funds_unlock_at
    from public.events e
    left join public.event_departures d on d.id = new.departure_id
    where e.id = new.event_id;
  end if;
  return new;
end; $$;

drop trigger if exists trg_stamp_funds_unlock on public.transactions;
create trigger trg_stamp_funds_unlock before insert on public.transactions
  for each row execute function public.stamp_funds_unlock();

-- The only place an organizer's balance is worked out.
create or replace function public.organizer_balance(p_vendor_id uuid)
returns table (available numeric, pending numeric, installments_held numeric, cleared numeric, next_unlock_at timestamptz)
language sql stable security definer set search_path = public as $$
  with sales as (
    select t.vendor_net as net,
      t.settlement_status = 'held' as held,
      case when t.provider is null then null
           else greatest(t.funds_unlock_at, coalesce(d.departs_at, e.end_date, e.start_date)) end as unlock_at,
      -- Called off before it happened: locked until refunds are dealt with.
      t.provider is not null and (
        e.status = 'cancelled' or d.status = 'cancelled'
        or e.deleted_at < greatest(t.funds_unlock_at, coalesce(d.departs_at, e.end_date, e.start_date))
      ) as called_off
    from public.transactions t
    join public.events e on e.id = t.event_id
    left join public.event_departures d on d.id = t.departure_id
    where e.organizer_id = p_vendor_id and t.status = 'success'
  ), rated as (
    select net, coalesce(held, false) as held, unlock_at,
      not coalesce(held, false) and not coalesce(called_off, false)
        and (unlock_at is null or unlock_at <= now()) as is_cleared
    from sales
  ), totals as (
    select coalesce(sum(net) filter (where is_cleared), 0) as cleared,
      coalesce(sum(net) filter (where not is_cleared and not held), 0) as pending,
      coalesce(sum(net) filter (where held), 0) as installments_held,
      min(unlock_at) filter (where not is_cleared and unlock_at > now()) as next_unlock_at
    from rated
  ), committed as (
    select coalesce(sum(w.amount + 50), 0) as total
    from public.withdrawals w
    where w.vendor_id = p_vendor_id and w.status in ('pending', 'approved')
  )
  select greatest(t.cleared - c.total, 0), t.pending, t.installments_held, t.cleared, t.next_unlock_at
  from totals t cross join committed c;
$$;

create or replace function public.request_organizer_withdrawal(p_vendor_id uuid, p_amount numeric)
returns public.withdrawals language plpgsql security definer set search_path = public as $$
declare
  v_fee constant numeric := 50;
  v_available numeric;
  v_row public.withdrawals;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'INVALID_AMOUNT' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('asikko_withdrawal:' || p_vendor_id::text, 0));
  select b.available into v_available from public.organizer_balance(p_vendor_id) b;
  if v_available < p_amount + v_fee then
    raise exception 'INSUFFICIENT_BALANCE' using errcode = 'P0001';
  end if;
  insert into public.withdrawals (vendor_id, amount, status, kind)
  values (p_vendor_id, p_amount, 'pending', 'organizer_sale') returning * into v_row;
  return v_row;
end; $$;

-- The bank reference the admin typed in when they sent the money.
alter table public.withdrawals add column if not exists transfer_reference text;

-- 3. Scheduled jobs ------------------------------------------------------------
create table if not exists public.cron_jobs (
  name text primary key,
  last_run_at timestamptz not null default now(),
  ok boolean not null default true,
  detail text
);
alter table public.cron_jobs enable row level security;
drop policy if exists "Admins read cron jobs" on public.cron_jobs;
create policy "Admins read cron jobs" on public.cron_jobs for select using (public.is_admin());

-- 4. Platform fee: 4% becomes 5%. A rate an admin chose themselves is kept. ------
do $$ begin
  if to_regclass('public.system_configurations') is not null then
    update public.system_configurations
    set value = jsonb_set(value, '{percentage}', '5'::jsonb)
    where key = 'platform_markup' and (value->>'percentage')::numeric = 4;
  end if;
end $$;

-- 5. Server-only functions -------------------------------------------------------
do $$
declare f text;
begin
  foreach f in array array[
    'public.claim_transaction_fulfillment(text)',
    'public.organizer_balance(uuid)',
    'public.request_organizer_withdrawal(uuid, numeric)',
    'public.stamp_funds_unlock()'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

notify pgrst, 'reload schema';
