-- ============================================================================
-- Per-event platform commission override (admin-set).
--
-- Admins can manually set a commission percentage on individual events via
-- /api/admin/events/commission. When `commission_percent` is NULL (default),
-- the event falls back to the global default in system_configurations →
-- platform_markup.percentage (4% unless changed). zero_fee_mode still wins
-- over everything.
--
-- Nullable-by-default means existing events keep using the global config with
-- no backfill needed. Idempotent.
-- ============================================================================

alter table public.events
  add column if not exists commission_percent numeric(5, 2);

comment on column public.events.commission_percent is
  'Admin-set per-event platform commission (%). NULL = use the global platform_markup.percentage default; zero_fee_mode still overrides to 0.';
