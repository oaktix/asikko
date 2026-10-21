-- Migration: System Architecture Performance & Resilience Upgrades
-- Date: 2026-10-21
-- Covers: Atomic ticket reservations, profiles email mirroring, and critical performance composite indexes.

-- 1. Profiles Email Mirroring & Auto-Sync
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS email text;
CREATE INDEX IF NOT EXISTS idx_profiles_email ON public.profiles (lower(email));

-- Backfill profiles email from auth.users where null
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'auth' AND table_name = 'users') THEN
    UPDATE public.profiles p
    SET email = u.email
    FROM auth.users u
    WHERE p.id = u.id AND (p.email IS NULL OR p.email = '');
  END IF;
END $$;

-- Trigger function to auto-sync email from auth.users to profiles on creation or update
CREATE OR REPLACE FUNCTION public.sync_profile_email()
RETURNS trigger AS $$
BEGIN
  UPDATE public.profiles
  SET email = NEW.email
  WHERE id = NEW.id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Bind trigger on auth.users if permissions permit
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'auth' AND table_name = 'users') THEN
    DROP TRIGGER IF EXISTS on_auth_user_email_sync ON auth.users;
    CREATE TRIGGER on_auth_user_email_sync
      AFTER INSERT OR UPDATE OF email ON auth.users
      FOR EACH ROW EXECUTE FUNCTION public.sync_profile_email();
  END IF;
EXCEPTION
  WHEN OTHERS THEN
    -- In some Supabase setups, service-role manages auth schema directly; ignore trigger creation failure if restricted
    RAISE NOTICE 'Could not bind trigger directly to auth.users: %', SQLERRM;
END $$;

-- 2. Ticket Inventory Reservation Engine (Prevents Flash Sale Overbooking)
CREATE TABLE IF NOT EXISTS public.ticket_reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid REFERENCES public.events(id) ON DELETE CASCADE,
  ticket_type_name text NOT NULL,
  quantity integer NOT NULL,
  reference text UNIQUE NOT NULL,
  status text NOT NULL DEFAULT 'reserved' CHECK (status IN ('reserved', 'claimed', 'expired')),
  expires_at timestamptz NOT NULL,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ticket_reservations_event ON public.ticket_reservations(event_id, ticket_type_name, status);
CREATE INDEX IF NOT EXISTS idx_ticket_reservations_expiry ON public.ticket_reservations(expires_at) WHERE status = 'reserved';

-- Atomic reservation RPC: guarantees zero overbooking under concurrency using advisory lock
CREATE OR REPLACE FUNCTION public.reserve_ticket_inventory(
  p_event_id uuid,
  p_ticket_type_name text,
  p_quantity integer,
  p_reference text,
  p_ttl_minutes integer DEFAULT 15
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tier jsonb;
  v_capacity integer;
  v_sold integer;
  v_reserved integer;
  v_available integer;
BEGIN
  -- Take transaction lock on the event row to serialize reservations for this event
  PERFORM pg_advisory_xact_lock(hashtextextended('inventory:' || p_event_id::text, 0));

  -- Get ticket tier capacity
  SELECT t INTO v_tier
  FROM events e, jsonb_array_elements(e.ticket_types) t
  WHERE e.id = p_event_id AND t->>'name' = p_ticket_type_name;

  IF v_tier IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Tier not found');
  END IF;

  v_capacity := (v_tier->>'capacity')::integer;

  IF v_capacity IS NOT NULL AND v_capacity > 0 THEN
    -- Active sold count
    SELECT count(*) INTO v_sold
    FROM tickets
    WHERE event_id = p_event_id 
      AND status IN ('active', 'used')
      AND ticket_type->>'name' = p_ticket_type_name;

    -- Active, unexpired reservations excluding this reference
    SELECT coalesce(sum(quantity), 0) INTO v_reserved
    FROM ticket_reservations
    WHERE event_id = p_event_id
      AND ticket_type_name = p_ticket_type_name
      AND status = 'reserved'
      AND reference != p_reference
      AND expires_at > now();

    v_available := v_capacity - (v_sold + v_reserved);

    IF v_available < p_quantity THEN
      RETURN jsonb_build_object('success', false, 'error', 'Insufficient inventory', 'available', v_available);
    END IF;
  END IF;

  -- Create or refresh reservation
  INSERT INTO ticket_reservations (event_id, ticket_type_name, quantity, reference, expires_at)
  VALUES (p_event_id, p_ticket_type_name, p_quantity, p_reference, now() + (p_ttl_minutes || ' minutes')::interval)
  ON CONFLICT (reference) DO UPDATE
  SET quantity = EXCLUDED.quantity,
      expires_at = EXCLUDED.expires_at,
      status = 'reserved';

  RETURN jsonb_build_object('success', true);
END;
$$;

-- Atomic claim reservation RPC
CREATE OR REPLACE FUNCTION public.claim_ticket_reservation(
  p_reference text
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.ticket_reservations
  SET status = 'claimed'
  WHERE reference = p_reference AND status = 'reserved';
END;
$$;

-- 3. Composite Performance & Scalability Indexes
CREATE INDEX IF NOT EXISTS idx_events_organizer_status ON public.events (organizer_id, status);
CREATE INDEX IF NOT EXISTS idx_events_status_start_date ON public.events (status, start_date);
CREATE INDEX IF NOT EXISTS idx_transactions_event_status_settlement ON public.transactions (event_id, status, settlement_status);
CREATE INDEX IF NOT EXISTS idx_transactions_buyer ON public.transactions (buyer_id);
CREATE INDEX IF NOT EXISTS idx_tickets_event_status ON public.tickets (event_id, status);
CREATE INDEX IF NOT EXISTS idx_tickets_unique_code ON public.tickets (unique_code);
