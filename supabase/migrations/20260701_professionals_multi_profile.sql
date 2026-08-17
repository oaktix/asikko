-- ============================================================
-- PROFESSIONALS — MULTI-PROFILE PER USER
-- ASIKKO Event Professionals Marketplace
-- Created: 2026-07-01
-- ============================================================
--
-- Goal: allow ONE account (user_id) to own MULTIPLE professional
-- profiles, each in a DIFFERENT category, each verified/approved
-- independently.
--
-- NOTE ON UNIQUENESS:
-- The original 20260619_professionals_marketplace.sql migration does
-- NOT place any UNIQUE constraint or unique index on
-- professionals(user_id) — it only created the NON-unique index
-- `idx_professionals_user_id`. Therefore multiple professional rows
-- per user are ALREADY permitted at the DB level and there is nothing
-- to drop. This migration only adds the helpful indexes below and a
-- partial UNIQUE index to prevent duplicate ACTIVE profiles in the
-- same category.
--
-- NOTE ON RLS:
-- The existing professionals RLS policies are all per-row and keyed on
-- `user_id = auth.uid()` (view / insert / update own). They already
-- work correctly for multiple rows owned by the same user — an owner
-- still only ever sees and manages their OWN rows, regardless of how
-- many they have. This migration intentionally does NOT change any RLS
-- policy.
-- ─────────────────────────────────────────────────────────────

-- Defensive: if a unique constraint/index on user_id ever existed
-- (it does not in 20260619, but be idempotent / forward-safe), drop it.
drop index if exists professionals_user_id_key;
alter table professionals drop constraint if exists professionals_user_id_key;

-- Composite index for listing a single user's profiles by category.
create index if not exists idx_professionals_user_category
  on professionals(user_id, category_id);

-- Prevent the SAME user from holding two ACTIVE (pending/approved)
-- profiles in the SAME category. A user CAN re-apply to a category
-- after a previous profile there was rejected or suspended.
create unique index if not exists uq_professionals_user_category_active
  on professionals(user_id, category_id)
  where status in ('pending', 'approved');
