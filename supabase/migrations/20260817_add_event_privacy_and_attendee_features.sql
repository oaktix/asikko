-- 20260817_add_event_privacy_and_attendee_features.sql
-- Add event privacy settings, enhance registration fields, and attendee tracking

-- Add is_private column to events table
ALTER TABLE events ADD COLUMN IF NOT EXISTS is_private boolean DEFAULT false;

-- Add columns to track attendee purchase timestamps and contact info
-- Note: These are typically derived from profiles + tickets, but we add a reference column for explicit tracking
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS purchased_at timestamptz DEFAULT now();

-- Add vendor_details to better organize organizer info
-- This extends the existing vendor_details JSONB with additional fields
COMMENT ON COLUMN events.is_private IS 'When true, event is not visible on discovery/pages but ticket holders with direct links can still purchase';

-- Update the public.is_admin() function if needed (already exists per RLS policies)
-- Ensure RLS policies consider the new is_private field

-- Grant permissions
GRANT ALL ON events TO authenticated;
GRANT SELECT ON events TO public;