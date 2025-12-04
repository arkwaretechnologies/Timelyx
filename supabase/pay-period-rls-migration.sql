-- Migration to add INSERT and UPDATE policies for pay_period_settings
-- This allows the admin API to save pay period settings to the database

-- Drop existing policies if they exist (to allow re-running this script)
DROP POLICY IF EXISTS "Allow insert pay_period_settings" ON pay_period_settings;
DROP POLICY IF EXISTS "Allow update pay_period_settings" ON pay_period_settings;

-- Allow insert and update for pay_period_settings (admin operations handled in API layer)
CREATE POLICY "Allow insert pay_period_settings" ON pay_period_settings FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow update pay_period_settings" ON pay_period_settings FOR UPDATE USING (true) WITH CHECK (true);




