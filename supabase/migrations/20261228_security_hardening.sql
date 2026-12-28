-- ============================================================================
-- Security + payment hardening. Safe to re-run. Run BEFORE deploying the code
-- that depends on it (the Transactpay webhook calls claim_transaction_fulfillment).
-- ============================================================================

-- True for the server's secret key, the SQL editor and auth triggers.
create or replace function public.is_trusted_writer()
returns boolean language sql stable set search_path = public as $$
  select auth.uid() is null or coalesce(auth.role(), '') = 'service_role';
$$;

-- ── 1. Profiles: users can't edit trusted fields ────────────────────────────
create or replace function public.protect_profile_fields()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_actor_role text;
  v_details jsonb;
  k text;
begin
  if public.is_trusted_writer() then return new; end if;
  select role into v_actor_role from public.profiles where id = auth.uid();

  if tg_op = 'INSERT' then
    if new.role is null or new.role not in ('user', 'vendor', 'professional') then
      new.role := 'user';
    end if;
    new.vendor_details := coalesce(new.vendor_details, '{}'::jsonb) - 'kyc' - 'verified';
    select u.email into new.email from auth.users u where u.id = new.id;
    return new;
  end if;

  -- Only super admins may grant or remove admin-level roles.
  if new.role is distinct from old.role
     and (coalesce(new.role, '') in ('admin', 'super_admin') or coalesce(old.role, '') in ('admin', 'super_admin'))
     and coalesce(v_actor_role, '') <> 'super_admin' then
    raise exception 'Only a super admin can change admin roles';
  end if;

  new.email := old.email;
  if coalesce(v_actor_role, '') not in ('admin', 'super_admin') then
    v_details := coalesce(new.vendor_details, '{}'::jsonb) - 'kyc' - 'verified';
    foreach k in array array['kyc', 'verified'] loop
      if coalesce(old.vendor_details, '{}'::jsonb) ? k then
        v_details := v_details || jsonb_build_object(k, old.vendor_details -> k);
      end if;
    end loop;
    new.vendor_details := v_details;
  end if;
  return new;
end; $$;

drop trigger if exists trg_protect_profile_fields on public.profiles;
create trigger trg_protect_profile_fields
  before insert or update on public.profiles
  for each row execute function public.protect_profile_fields();

-- ── 2. Events: organizers can't set their own commission ────────────────────
create or replace function public.protect_event_commission()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.is_trusted_writer() or public.is_admin() then return new; end if;
  if tg_op = 'INSERT' then
    new.commission_percent := null;
  else
    new.commission_percent := old.commission_percent;
  end if;
  return new;
end; $$;

drop trigger if exists trg_protect_event_commission on public.events;
create trigger trg_protect_event_commission
  before insert or update on public.events
  for each row execute function public.protect_event_commission();

-- ── 2b. Professionals can't approve, verify or feature themselves ───────────
create or replace function public.protect_professional_status()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.is_trusted_writer() or public.is_admin() then return new; end if;
  if tg_op = 'INSERT' then
    new.status := 'pending';
    new.verified := false;
    new.featured := false;
  else
    new.status := old.status;
    new.verified := old.verified;
    new.featured := old.featured;
  end if;
  return new;
end; $$;

drop trigger if exists trg_protect_professional_status on public.professionals;
create trigger trg_protect_professional_status
  before insert or update on public.professionals
  for each row execute function public.protect_professional_status();

-- ── 3. Coupons: organizers only, and only for their own events ──────────────
create or replace function public.can_manage_coupon(p_creator uuid, p_event uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select p_creator = auth.uid()
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'vendor')
    and (p_event is null
         or exists (select 1 from public.events e where e.id = p_event and e.organizer_id = auth.uid()));
$$;

drop policy if exists "Vendors create own coupons" on public.coupons;
create policy "Vendors create own coupons" on public.coupons
  for insert to authenticated with check (public.can_manage_coupon(creator_id, event_id));

drop policy if exists "Vendors update own coupons" on public.coupons;
create policy "Vendors update own coupons" on public.coupons
  for update to authenticated using (creator_id = auth.uid())
  with check (public.can_manage_coupon(creator_id, event_id));

-- Never exceeds max_uses, even when several payments land together.
create or replace function public.increment_coupon_usage(coupon_code_param text)
returns void language sql security definer set search_path = public as $$
  update public.coupons set used_count = coalesce(used_count, 0) + 1
  where code = coupon_code_param and (max_uses is null or coalesce(used_count, 0) < max_uses);
$$;

-- ── 4. Withdrawals: created only by the server-side functions ───────────────
drop policy if exists "Vendors can insert own withdrawals" on public.withdrawals;
drop policy if exists "Super Admin Full Access" on public.withdrawals;
alter table public.withdrawals drop constraint if exists withdrawals_amount_positive;
alter table public.withdrawals add constraint withdrawals_amount_positive check (amount > 0) not valid;

-- Undo the Bachs migration if it was ever applied: payouts are manual again.
do $$ begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'withdrawals' and column_name = 'gateway') then
    alter table public.withdrawals alter column gateway drop default;
  end if;
end $$;

create or replace function public.request_organizer_withdrawal(p_vendor_id uuid, p_amount numeric)
returns public.withdrawals language plpgsql security definer set search_path = public as $$
declare
  v_fee constant numeric := 50;
  v_sales numeric;
  v_committed numeric;
  v_row public.withdrawals;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'INVALID_AMOUNT' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('asikko_withdrawal:' || p_vendor_id::text, 0));

  select coalesce(sum(t.vendor_net), 0) into v_sales
  from public.transactions t join public.events e on e.id = t.event_id
  where e.organizer_id = p_vendor_id and t.status = 'success'
    and t.settlement_status in ('immediate', 'released');

  select coalesce(sum(w.amount + v_fee), 0) into v_committed
  from public.withdrawals w
  where w.vendor_id = p_vendor_id and w.status in ('pending', 'approved');

  if v_sales - v_committed < p_amount + v_fee then
    raise exception 'INSUFFICIENT_BALANCE' using errcode = 'P0001';
  end if;

  insert into public.withdrawals (vendor_id, amount, status, kind)
  values (p_vendor_id, p_amount, 'pending', 'organizer_sale') returning * into v_row;
  return v_row;
end; $$;

create or replace function public.request_affiliate_withdrawal(p_affiliate_id uuid, p_amount numeric)
returns public.withdrawals language plpgsql security definer set search_path = public as $$
declare
  v_fee constant numeric := 50;
  v_row public.withdrawals;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'INVALID_AMOUNT' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('asikko_withdrawal:' || p_affiliate_id::text, 0));
  if public.affiliate_withdrawable_balance(p_affiliate_id) < p_amount + v_fee then
    raise exception 'INSUFFICIENT_BALANCE' using errcode = 'P0001';
  end if;
  insert into public.withdrawals (vendor_id, amount, status, kind)
  values (p_affiliate_id, p_amount, 'pending', 'affiliate') returning * into v_row;
  return v_row;
end; $$;

-- FlexPay refund requests go through the API, which sets the amount itself.
drop policy if exists "Users create own refund requests" on public.flexpay_refund_requests;

-- ── 5. Reservations: private table, one shared availability rule ────────────
alter table public.ticket_reservations enable row level security;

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
      + coalesce(public.flexpay_reserved_count(p_event_id, p_ticket_type_name), 0);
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

-- ── 6. Payment fulfilment: exactly one worker, resumable after a crash ──────
alter table public.transactions add column if not exists fulfillment_claimed_at timestamptz;
alter table public.transactions add column if not exists fulfilled_at timestamptz;

-- Returns 'claimed' (first run), 'resumed' (a previous run died), 'busy' or 'done'.
create or replace function public.claim_transaction_fulfillment(p_reference text)
returns text language plpgsql security definer set search_path = public as $$
declare v public.transactions;
begin
  select * into v from public.transactions where reference = p_reference for update;
  if not found then return 'missing'; end if;
  if v.fulfilled_at is not null then return 'done'; end if;
  if v.fulfillment_claimed_at is null then
    -- Paid before this migration existed: already handled by the old code.
    if v.status <> 'pending' then return 'done'; end if;
    update public.transactions set fulfillment_claimed_at = now() where id = v.id;
    return 'claimed';
  end if;
  if v.fulfillment_claimed_at > now() - interval '3 minutes' then return 'busy'; end if;
  update public.transactions set fulfillment_claimed_at = now() where id = v.id;
  return 'resumed';
end; $$;

-- ── 7. FlexPay: record an installment and advance the plan in one step ──────
create or replace function public.flexpay_record_installment(
  p_plan_id uuid, p_amount numeric, p_reference text, p_transaction_id uuid, p_gateway_response jsonb
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_plan public.payment_plans;
  v_amount numeric := round(p_amount, 2);
  v_paid numeric;
  v_completes boolean;
  v_fee numeric;
  v_active boolean;
begin
  select * into v_plan from public.payment_plans where id = p_plan_id for update;
  if not found then raise exception 'PLAN_NOT_FOUND'; end if;
  if exists (select 1 from public.payment_plan_installments where reference = p_reference) then
    return jsonb_build_object('duplicate', true, 'was_first', false, 'inactive', false);
  end if;

  v_active := v_plan.status in ('reserved', 'active_installment');
  v_paid := round(coalesce(v_plan.amount_paid, 0) + v_amount, 2);
  v_completes := v_paid + 0.001 >= v_plan.total_amount;
  if v_completes then
    select round(v_plan.platform_fee_total - coalesce(sum(platform_fee_portion), 0), 2) into v_fee
    from public.payment_plan_installments where plan_id = p_plan_id;
  else
    v_fee := case when v_plan.total_amount > 0
      then round(v_amount * v_plan.platform_fee_total / v_plan.total_amount, 2) else 0 end;
  end if;
  v_fee := least(greatest(coalesce(v_fee, 0), 0), v_amount);

  insert into public.payment_plan_installments
    (plan_id, amount, platform_fee_portion, organizer_portion, transaction_id, reference,
     gateway_response, settlement_status, paid_at)
  values (p_plan_id, v_amount, v_fee, v_amount - v_fee, p_transaction_id, p_reference,
          coalesce(p_gateway_response, '{}'::jsonb), 'held', now());

  -- A late payment is recorded but must never revive a cancelled plan.
  update public.payment_plans set
    amount_paid = v_paid,
    status = case when not v_active then status
                  when v_completes then 'fully_paid'
                  when coalesce(v_plan.amount_paid, 0) > 0 then 'active_installment'
                  else 'reserved' end,
    completed_at = case when v_active and v_completes then now() else completed_at end
  where id = p_plan_id;

  return jsonb_build_object('duplicate', false, 'inactive', not v_active,
                            'was_first', coalesce(v_plan.amount_paid, 0) <= 0.001);
end; $$;

-- ── 8. Storage: ticket QR files can't be listed; users only touch own media ─
-- Public buckets still serve files by exact URL, so existing emails keep working.
drop policy if exists "Public Access to QR Codes" on storage.objects;
drop policy if exists "Service Role can manage QR Codes" on storage.objects;
drop policy if exists "app media public read" on storage.objects;
create policy "app media public read" on storage.objects for select
  using (bucket_id in ('event-banners', 'portfolio-images', 'professional-images'));

drop policy if exists "app media authenticated update" on storage.objects;
create policy "app media authenticated update" on storage.objects for update to authenticated
  using (bucket_id in ('event-banners', 'portfolio-images', 'professional-images') and owner_id = auth.uid()::text)
  with check (bucket_id in ('event-banners', 'portfolio-images', 'professional-images') and owner_id = auth.uid()::text);

drop policy if exists "app media authenticated delete" on storage.objects;
create policy "app media authenticated delete" on storage.objects for delete to authenticated
  using (bucket_id in ('event-banners', 'portfolio-images', 'professional-images') and owner_id = auth.uid()::text);

-- ── 9. Server-only functions ────────────────────────────────────────────────
do $$
declare f text;
begin
  foreach f in array array[
    'public.request_organizer_withdrawal(uuid, numeric)',
    'public.request_affiliate_withdrawal(uuid, numeric)',
    'public.reserve_ticket_inventory(uuid, text, integer, text, integer)',
    'public.claim_ticket_reservation(text)',
    'public.increment_coupon_usage(text)',
    'public.claim_transaction_fulfillment(text)',
    'public.flexpay_record_installment(uuid, numeric, text, uuid, jsonb)'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

notify pgrst, 'reload schema';
