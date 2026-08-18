-- 20260818_add_event_custom_message.sql
-- Add custom_message column to events table for organizer-branded ticket messages

-- Add custom_message column to events table
ALTER TABLE events ADD COLUMN IF NOT EXISTS custom_message text;

-- Update comment
COMMENT ON COLUMN events.custom_message IS 'Organizer-custom message included in ticket delivery emails instead of default ASikko messaging. NULL uses default behavior.';

-- Grant permissions
GRANT ALL ON events TO authenticated;
GRANT SELECT ON events TO public;