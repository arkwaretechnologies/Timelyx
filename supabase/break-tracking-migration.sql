-- Add break_start_time column to attendance table for tracking active breaks
-- Run this SQL in your Supabase SQL Editor

ALTER TABLE attendance 
ADD COLUMN IF NOT EXISTS break_start_time TIMESTAMP WITH TIME ZONE;

-- Create index for faster queries on active breaks
CREATE INDEX IF NOT EXISTS idx_attendance_break_start ON attendance(break_start_time) 
WHERE break_start_time IS NOT NULL;




