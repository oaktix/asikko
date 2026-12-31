-- ============================================================================
-- Affiliate withdrawals no longer reduce an organizer's ticket balance.
-- Affiliate earnings have their own balance: affiliate_withdrawable_balance().
-- Safe to re-run. Needs 20270102_bachs_payments.sql first.
-- ============================================================================

-- Same as before, except that `committed` counts only ticket-sale withdrawals.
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
    where w.vendor_id = p_vendor_id and w.kind = 'organizer_sale' and w.status in ('pending', 'approved')
  )
  select greatest(t.cleared - c.total, 0), t.pending, t.installments_held, t.cleared, t.next_unlock_at
  from totals t cross join committed c;
$$;

revoke all on function public.organizer_balance(uuid) from public, anon, authenticated;
grant execute on function public.organizer_balance(uuid) to service_role;

notify pgrst, 'reload schema';
