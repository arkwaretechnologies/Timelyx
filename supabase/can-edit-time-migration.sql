-- Add can_edit_time permission field to users table
-- Run this SQL in your Supabase SQL Editor

ALTER TABLE users 
ADD COLUMN IF NOT EXISTS can_edit_time BOOLEAN DEFAULT true;

-- Update existing records to allow editing by default
UPDATE users 
SET can_edit_time = true 
WHERE can_edit_time IS NULL;

