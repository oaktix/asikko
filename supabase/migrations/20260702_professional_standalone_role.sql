-- ============================================================
-- PROFESSIONAL — STANDALONE ACCOUNT ROLE
-- ASIKKO Event Professionals Marketplace
-- Created: 2026-07-02
-- ============================================================
--
-- Goal: make "professional" a first-class, STANDALONE account type
-- with its own authentication, parallel to "vendor" (organizer) and
-- "user" (attendee). A professional account is NOT attached to an
-- attendee account/dashboard.
--
-- This adds 'professional' to the allowed values of profiles.role.
-- The change is additive and backwards-compatible: existing rows and
-- the self-role-escalation guard trigger are unaffected.
-- ─────────────────────────────────────────────────────────────

alter table profiles drop constraint if exists profiles_role_check;

alter table profiles
  add constraint profiles_role_check
  check (role = any (array[
    'user'::text,
    'vendor'::text,
    'professional'::text,
    'staff'::text,
    'admin'::text,
    'super_admin'::text
  ]));
