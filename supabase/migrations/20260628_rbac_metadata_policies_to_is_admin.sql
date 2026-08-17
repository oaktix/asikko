-- ============================================================================
-- RBAC hardening (pass 2): replace every admin RLS policy that trusted the
-- client-settable auth.jwt() user_metadata.role with the authoritative
-- public.is_admin() (reads profiles.role, SECURITY DEFINER). Closes the data-
-- layer escalation path on all remaining tables.
-- ============================================================================

-- coupons
drop policy if exists "Admins manage all coupons" on public.coupons;
create policy "Admins manage all coupons" on public.coupons for all using (public.is_admin());

-- event_team_members
drop policy if exists "Admins manage all team members" on public.event_team_members;
create policy "Admins manage all team members" on public.event_team_members for all using (public.is_admin());

-- event_team_requests
drop policy if exists "Admins manage all team requests" on public.event_team_requests;
create policy "Admins manage all team requests" on public.event_team_requests for all using (public.is_admin());

-- events
drop policy if exists "Admins manage all events" on public.events;
create policy "Admins manage all events" on public.events for all using (public.is_admin());

-- professional_analytics
drop policy if exists "Admins view all analytics" on public.professional_analytics;
create policy "Admins view all analytics" on public.professional_analytics for select using (public.is_admin());

-- professional_bookings
drop policy if exists "Admins manage all bookings" on public.professional_bookings;
create policy "Admins manage all bookings" on public.professional_bookings for all using (public.is_admin());

-- professional_categories
drop policy if exists "Admins manage categories" on public.professional_categories;
create policy "Admins manage categories" on public.professional_categories for all using (public.is_admin());

-- professional_inquiries
drop policy if exists "Admins manage all inquiries" on public.professional_inquiries;
create policy "Admins manage all inquiries" on public.professional_inquiries for all using (public.is_admin());

-- professional_portfolio
drop policy if exists "Admins can manage all portfolios" on public.professional_portfolio;
create policy "Admins can manage all portfolios" on public.professional_portfolio for all using (public.is_admin());

-- professional_reviews
drop policy if exists "Admins manage reviews" on public.professional_reviews;
create policy "Admins manage reviews" on public.professional_reviews for all using (public.is_admin());

-- professionals
drop policy if exists "Admins can manage all professionals" on public.professionals;
create policy "Admins can manage all professionals" on public.professionals for all using (public.is_admin());
drop policy if exists "Admins can view all professionals" on public.professionals;
create policy "Admins can view all professionals" on public.professionals for select using (public.is_admin());

-- withdrawals
drop policy if exists "Admins can manage all withdrawals" on public.withdrawals;
create policy "Admins can manage all withdrawals" on public.withdrawals for all using (public.is_admin());
