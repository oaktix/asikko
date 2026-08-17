-- ============================================================
-- EVENTS — add absorb_fees column
-- ASIKKO
-- Created: 2026-07-05
-- ============================================================
--
-- BUG: event creation/update failed with
--   "Could not find the 'absorb_fees' column of 'events' in the schema cache"
-- The app reads/writes events.absorb_fees (organizer chooses to absorb the
-- payment processing fee instead of passing it to the buyer — see
-- EventCreationWizard, checkout/initialize, ticket selection, admin list), but
-- the column did not exist on the events table.
-- ─────────────────────────────────────────────────────────────

alter table public.events
  add column if not exists absorb_fees boolean not null default false;
