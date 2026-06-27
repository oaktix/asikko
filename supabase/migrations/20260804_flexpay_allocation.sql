-- ---------------------------------------------------------------------------
-- FlexPay per-ticket-type allocation helper
--
-- Ticket types are JSONB embedded in events.ticket_types. Each tier may carry an
-- optional `flexpay_allocation` (number) capping how many ticket *slots* (ticket
-- count) may be sold on FlexPay for that tier. null/undefined = UNLIMITED.
--
-- This function returns the allocation currently USED for a given event/tier.
-- It is QUERY-DERIVED (no stored counter): a "slot" is the ticket quantity tied
-- to a plan (sum of metadata->>'quantity', consistent with flexpay_reserved_count).
--
-- Statuses counted as "in use":
--   active_installment  (first payment made, plan in progress)
--   fully_paid          (paid off, awaiting ticket issuance)
--   ticket_issued       (QR tickets issued)
-- Excluded (do NOT consume allocation):
--   reserved            (no first payment yet)
--   cancelled_incomplete / refunded  (auto-restored — no longer counted)
--
-- Restoration is therefore implicit: when a plan's status leaves the "in use"
-- set, its slots stop counting automatically — no decrement logic required.
--
-- SECURITY DEFINER so the public checkout path can read it irrespective of RLS.
-- Mirrors the column/metadata pattern of public.flexpay_reserved_count
-- (subject_type = 'event_ticket' AND subject_id = p_event_id; tier keyed off
-- metadata->>'ticket_type_name'). The event FK column on payment_plans is
-- `subject_id` (there is no `event_id` column on payment_plans).
-- Idempotent via create or replace.
-- ---------------------------------------------------------------------------
create or replace function public.flexpay_allocation_used(p_event_id uuid, p_ticket_type_name text)
returns integer
language sql
security definer
stable
as $$
  -- Safe cast: this RPC runs on the public event-detail render path, so a single
  -- malformed metadata.quantity must never raise (which would 500 the page).
  -- Non-numeric / empty quantity falls back to 1 ticket.
  select coalesce(sum(
           case
             when metadata->>'quantity' ~ '^[0-9]+$' then (metadata->>'quantity')::int
             else 1
           end
         ), 0)::int
  from public.payment_plans
  where subject_type = 'event_ticket'
    and subject_id = p_event_id
    and metadata->>'ticket_type_name' = p_ticket_type_name
    and status in ('active_installment','fully_paid','ticket_issued');
$$;

grant execute on function public.flexpay_allocation_used(uuid, text) to anon, authenticated, service_role;
