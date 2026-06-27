-- Withdrawal double-submit race guard (issue #11 deferred item).
-- Both withdrawal flows previously did read-then-write with no atomicity:
-- two concurrent requests could each pass the balance check and both insert,
-- over-withdrawing. These SECURITY DEFINER functions take a per-user advisory
-- transaction lock, recompute the authoritative balance INSIDE the lock, and
-- insert the pending withdrawal atomically. The lock key is the user id only
-- (not kind) so a user's organizer + affiliate requests serialize against each
-- other — the organizer balance subtracts ALL of a user's pending/approved
-- withdrawals regardless of kind, so they must not race.

-- ── Organizer withdrawal (kind='organizer_sale') ─────────────────────────────
create or replace function public.request_organizer_withdrawal(
  p_vendor_id uuid,
  p_amount numeric
) returns public.withdrawals
language plpgsql
security definer
set search_path = public
as $$
declare
  v_fee constant numeric := 50;
  v_total_sales numeric;
  v_committed numeric;
  v_available numeric;
  v_row public.withdrawals;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'INVALID_AMOUNT' using errcode = 'P0001';
  end if;

  -- Serialize concurrent withdrawal requests for this user (released at txn end).
  perform pg_advisory_xact_lock(hashtextextended('asikko_withdrawal:' || p_vendor_id::text, 0));

  -- Withdrawable sales: organizer's successful, non-held (immediate/released) net.
  select coalesce(sum(t.vendor_net), 0) into v_total_sales
  from public.transactions t
  join public.events e on e.id = t.event_id
  where e.organizer_id = p_vendor_id
    and t.status = 'success'
    and t.settlement_status in ('immediate', 'released');

  -- Already committed: all pending/approved withdrawals + ₦50 fee each
  -- (mirrors src/app/api/organizer/withdrawals/route.ts exactly).
  select coalesce(sum(w.amount + v_fee), 0) into v_committed
  from public.withdrawals w
  where w.vendor_id = p_vendor_id
    and w.status in ('pending', 'approved');

  v_available := v_total_sales - v_committed;

  if v_available < p_amount + v_fee then
    raise exception 'INSUFFICIENT_BALANCE' using errcode = 'P0001';
  end if;

  insert into public.withdrawals (vendor_id, amount, status, kind)
  values (p_vendor_id, p_amount, 'pending', 'organizer_sale')
  returning * into v_row;

  return v_row;
end;
$$;

-- ── Affiliate withdrawal (kind='affiliate') ──────────────────────────────────
create or replace function public.request_affiliate_withdrawal(
  p_affiliate_id uuid,
  p_amount numeric
) returns public.withdrawals
language plpgsql
security definer
set search_path = public
as $$
declare
  v_fee constant numeric := 50;
  v_available numeric;
  v_row public.withdrawals;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'INVALID_AMOUNT' using errcode = 'P0001';
  end if;

  -- Same lock key as the organizer flow (user id only) so the two pools serialize.
  perform pg_advisory_xact_lock(hashtextextended('asikko_withdrawal:' || p_affiliate_id::text, 0));

  -- Authoritative affiliate balance (approved commission − affiliate withdrawals),
  -- recomputed inside the lock.
  v_available := public.affiliate_withdrawable_balance(p_affiliate_id);

  if v_available < p_amount + v_fee then
    raise exception 'INSUFFICIENT_BALANCE' using errcode = 'P0001';
  end if;

  insert into public.withdrawals (vendor_id, amount, status, kind)
  values (p_affiliate_id, p_amount, 'pending', 'affiliate')
  returning * into v_row;

  return v_row;
end;
$$;

revoke all on function public.request_organizer_withdrawal(uuid, numeric) from public;
revoke all on function public.request_affiliate_withdrawal(uuid, numeric) from public;
grant execute on function public.request_organizer_withdrawal(uuid, numeric) to authenticated, service_role;
grant execute on function public.request_affiliate_withdrawal(uuid, numeric) to authenticated, service_role;
