-- Event websites: free drafts before an address is chosen, and expiry 60 days
-- after the event. Safe to re-run.
alter table public.event_sites alter column subdomain drop not null;
alter table public.event_sites add column if not exists expiry_warned_at timestamptz;
alter table public.event_sites add column if not exists expired_at timestamptz;
notify pgrst, 'reload schema';
