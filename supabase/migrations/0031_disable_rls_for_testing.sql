-- Disable RLS temporarily to diagnose schema cache issues
-- This migration helps identify if RLS policies are causing the problem

-- Temporarily disable RLS on tables that exist
ALTER TABLE IF EXISTS schools DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS school_admins DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS profiles DISABLE ROW LEVEL SECURITY;

-- Re-enable after testing
-- Run this after you verify everything works:
/*
ALTER TABLE schools ENABLE ROW LEVEL SECURITY;
ALTER TABLE school_admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
*/

-- Note: You can run the commented section once registration works to re-enable security
