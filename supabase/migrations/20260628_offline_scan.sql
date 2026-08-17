-- =====================================================================
-- Phase 4 — Offline QR scanning (Organizer Mode)
-- =====================================================================
-- Adds the server-side audit + conflict tables that back the offline
-- check-in sync flow (POST /api/scan/sync). The `scanners` table already
-- exists in the base schema (supabase/schema.sql) — we DO NOT recreate it,
-- but we ensure a helpful lookup index exists.
--
-- Idempotent throughout. Depends on:
--   - public.events(organizer_id)            (base schema)
--   - public.tickets(id)                     (base schema)
--   - public.scanners(event_id, staff_id)    (base schema)
--   - public.is_admin()                      (20260627_rbac_role_hardening)
--
-- RLS: the event organizer (events.organizer_id = auth.uid()) OR a scanner
-- assigned to that event OR an admin (public.is_admin()) may SELECT. Inserts
-- are performed with the service-role key (POST /api/scan/sync), which
-- bypasses RLS — so no INSERT policies are defined for authenticated users.
-- =====================================================================

-- Lookup index for scanner-authorization checks (idempotent; table pre-exists).
create index if not exists idx_scanners_event_staff
  on public.scanners (event_id, staff_id);

-- ---------------------------------------------------------------------
-- check_in_audit — one row per recorded check-in (online or offline).
-- ---------------------------------------------------------------------
create table if not exists public.check_in_audit (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid references public.tickets(id) on delete cascade,
  event_id uuid references public.events(id) on delete cascade,
  scanned_by uuid references public.profiles(id),
  scanned_by_device text,
  scanned_at timestamptz,
  source text check (source in ('online', 'offline')) default 'online',
  sync_status text check (sync_status in ('synced', 'pending', 'conflict')) default 'synced',
  server_received_at timestamptz default now(),
  created_at timestamptz default now()
);

create index if not exists idx_check_in_audit_event on public.check_in_audit (event_id);
create index if not exists idx_check_in_audit_ticket on public.check_in_audit (ticket_id);

alter table public.check_in_audit enable row level security;

drop policy if exists "Organizer/scanner/admin read check_in_audit" on public.check_in_audit;
create policy "Organizer/scanner/admin read check_in_audit"
  on public.check_in_audit
  for select
  using (
    public.is_admin()
    or exists (
      select 1 from public.events e
      where e.id = check_in_audit.event_id
        and e.organizer_id = auth.uid()
    )
    or exists (
      select 1 from public.scanners s
      where s.event_id = check_in_audit.event_id
        and s.staff_id = auth.uid()
    )
  );

-- ---------------------------------------------------------------------
-- check_in_conflicts — duplicate-scan conflicts detected on sync.
-- ---------------------------------------------------------------------
create table if not exists public.check_in_conflicts (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid references public.tickets(id) on delete cascade,
  event_id uuid references public.events(id) on delete cascade,
  device_id text,
  scanned_at timestamptz,
  conflicting_device text,
  conflicting_scanned_at timestamptz,
  resolution text default 'unresolved',
  detail jsonb default '{}'::jsonb,
  created_at timestamptz default now()
);

create index if not exists idx_check_in_conflicts_event on public.check_in_conflicts (event_id);

alter table public.check_in_conflicts enable row level security;

drop policy if exists "Organizer/scanner/admin read check_in_conflicts" on public.check_in_conflicts;
create policy "Organizer/scanner/admin read check_in_conflicts"
  on public.check_in_conflicts
  for select
  using (
    public.is_admin()
    or exists (
      select 1 from public.events e
      where e.id = check_in_conflicts.event_id
        and e.organizer_id = auth.uid()
    )
    or exists (
      select 1 from public.scanners s
      where s.event_id = check_in_conflicts.event_id
        and s.staff_id = auth.uid()
    )
  );
