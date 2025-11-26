-- Add break_minutes column to attendance table
-- Run this SQL in your Supabase SQL Editor

ALTER TABLE attendance 
ADD COLUMN IF NOT EXISTS break_minutes INTEGER DEFAULT 0;

-- Update existing records to have 0 break minutes if null
UPDATE attendance 
SET break_minutes = 0 
WHERE break_minutes IS NULL;

