-- ============================================================================
-- Admin RLS for `transactions` + realtime safety net for admin list pages.
--
-- Problem: the 20260628_rbac_metadata_policies_to_is_admin migration hardened
-- admin RLS on 11 tables but skipped `transactions`. The admin transactions
-- list page renders server-side (service role, bypasses RLS) but re-queries on
-- every realtime event using the browser/anon client. With no admin policy,
-- that re-query returns zero rows and wipes the entire ledger.
--
-- Fix: add an admin policy on `transactions` using the authoritative
-- public.is_admin() (reads profiles.role, SECURITY DEFINER). Idempotent.
-- ============================================================================

drop policy if exists "Admins manage all transactions" on public.transactions;
create policy "Admins manage all transactions"
  on public.transactions
  for all
  using (public.is_admin());