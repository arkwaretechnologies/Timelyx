-- Additional tables for Admin functionality
-- Run this SQL in your Supabase SQL Editor after the main schema

-- SHIFTS table (shift templates) - Must be created first since teams references it
CREATE TABLE IF NOT EXISTS shifts (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
);

-- TEAMS table
CREATE TABLE IF NOT EXISTS teams (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  shift_id BIGINT REFERENCES shifts(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
);

-- USER_TEAMS junction table (many-to-many relationship)
CREATE TABLE IF NOT EXISTS user_teams (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID REFERENCES users(id) ON DELETE CASCADE NOT NULL,
  team_id BIGINT REFERENCES teams(id) ON DELETE CASCADE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
  UNIQUE(user_id, team_id)
);

-- PAY_PERIOD_SETTINGS table
CREATE TABLE IF NOT EXISTS pay_period_settings (
  id BIGSERIAL PRIMARY KEY,
  biweekly_start_date DATE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
);

-- Insert default pay period setting if none exists
INSERT INTO pay_period_settings (biweekly_start_date)
SELECT CURRENT_DATE
WHERE NOT EXISTS (SELECT 1 FROM pay_period_settings)
LIMIT 1;

-- Indexes for better performance
CREATE INDEX IF NOT EXISTS idx_teams_shift_id ON teams(shift_id);
CREATE INDEX IF NOT EXISTS idx_user_teams_user_id ON user_teams(user_id);
CREATE INDEX IF NOT EXISTS idx_user_teams_team_id ON user_teams(team_id);

-- Enable RLS (Row Level Security)
ALTER TABLE teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE shifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE pay_period_settings ENABLE ROW LEVEL SECURITY;

-- Policies: Allow admins to manage everything
-- For now, we'll use service role or disable RLS for admin operations
-- In production, you'd want proper role-based policies

-- Drop existing policies if they exist (to allow re-running this script)
DROP POLICY IF EXISTS "Allow read teams" ON teams;
DROP POLICY IF EXISTS "Allow read shifts" ON shifts;
DROP POLICY IF EXISTS "Allow read pay_period_settings" ON pay_period_settings;
DROP POLICY IF EXISTS "Allow insert pay_period_settings" ON pay_period_settings;
DROP POLICY IF EXISTS "Allow update pay_period_settings" ON pay_period_settings;

-- Allow all authenticated users to read (for now)
CREATE POLICY "Allow read teams" ON teams FOR SELECT USING (true);
CREATE POLICY "Allow read shifts" ON shifts FOR SELECT USING (true);
CREATE POLICY "Allow read pay_period_settings" ON pay_period_settings FOR SELECT USING (true);

-- Allow insert and update for pay_period_settings (admin operations handled in API layer)
CREATE POLICY "Allow insert pay_period_settings" ON pay_period_settings FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow update pay_period_settings" ON pay_period_settings FOR UPDATE USING (true) WITH CHECK (true);

-- Note: For admin operations, we'll handle authorization in the API layer
-- You may want to add more restrictive policies based on your needs

