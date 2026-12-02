-- Fix RLS Policies for school_tv_channels and school_fees
-- Ensures NULL-safe comparisons for profile.school_id

-- =============================================
-- 1. FIX SCHOOL_TV_CHANNELS RLS POLICIES
-- =============================================

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'school_tv_channels'
  ) THEN
    -- Drop existing policies
    DROP POLICY IF EXISTS "View school TV channels" ON public.school_tv_channels;
    DROP POLICY IF EXISTS "Admins can create TV channels" ON public.school_tv_channels;
    DROP POLICY IF EXISTS "Admins can update TV channels" ON public.school_tv_channels;

    -- Recreate with NULL-safe policies
    -- SELECT: School members can view active TV channels
    CREATE POLICY "View school TV channels"
      ON public.school_tv_channels FOR SELECT
      USING (
        school_id IS NOT NULL AND
        school_id = (SELECT school_id FROM public.profiles WHERE id = auth.uid()) AND
        status = 'active'
      );

    -- INSERT: Only school admins can create TV channels
    CREATE POLICY "Admins can create TV channels"
      ON public.school_tv_channels FOR INSERT
      WITH CHECK (
        school_id IS NOT NULL AND
        school_id = (SELECT COALESCE(school_id, NULL) FROM public.profiles WHERE id = auth.uid()) AND
        (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin' AND
        created_by = auth.uid()
      );

    -- UPDATE: Only school admins can update TV channels
    CREATE POLICY "Admins can update TV channels"
      ON public.school_tv_channels FOR UPDATE
      USING (
        school_id = (SELECT school_id FROM public.profiles WHERE id = auth.uid()) AND
        (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin'
      );

    -- DELETE: Only school admins can delete TV channels
    CREATE POLICY "Admins can delete TV channels"
      ON public.school_tv_channels FOR DELETE
      USING (
        school_id = (SELECT school_id FROM public.profiles WHERE id = auth.uid()) AND
        (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin'
      );
  END IF;
END;
$$;

-- =============================================
-- 2. FIX SCHOOL_FEES RLS POLICIES
-- =============================================

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'school_fees'
  ) THEN
    -- Drop existing policies
    DROP POLICY IF EXISTS "Admins can view school fees" ON public.school_fees;
    DROP POLICY IF EXISTS "Admins can create school fees" ON public.school_fees;
    DROP POLICY IF EXISTS "Admins can update school fees" ON public.school_fees;

    -- Recreate with NULL-safe policies
    -- SELECT: Only school admins can view fees
    CREATE POLICY "Admins can view school fees"
      ON public.school_fees FOR SELECT
      USING (
        school_id IS NOT NULL AND
        school_id = (SELECT school_id FROM public.profiles WHERE id = auth.uid()) AND
        (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin'
      );

    -- INSERT: Only school admins can create fees
    CREATE POLICY "Admins can create school fees"
      ON public.school_fees FOR INSERT
      WITH CHECK (
        school_id IS NOT NULL AND
        school_id = (SELECT COALESCE(school_id, NULL) FROM public.profiles WHERE id = auth.uid()) AND
        (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin'
      );

    -- UPDATE: Only school admins can update fees
    CREATE POLICY "Admins can update school fees"
      ON public.school_fees FOR UPDATE
      USING (
        school_id = (SELECT school_id FROM public.profiles WHERE id = auth.uid()) AND
        (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin'
      );
  END IF;
END;
$$;

-- =============================================
-- 3. ENSURE PROFILE SCHOOL_ID IS SET FOR ADMINS
-- =============================================
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'school_id'
  ) THEN
    -- Create or replace function to ensure admin has school_id
    CREATE OR REPLACE FUNCTION public.ensure_admin_school_id()
    RETURNS TRIGGER AS $ensure_admin$
    BEGIN
      -- If this is an admin profile and school_id is null, try to find their school
      IF NEW.role = 'admin' AND NEW.school_id IS NULL THEN
        SELECT id INTO NEW.school_id FROM public.schools WHERE admin_id = NEW.id LIMIT 1;
      END IF;
      RETURN NEW;
    END;
    $ensure_admin$ LANGUAGE plpgsql;

    -- Drop existing trigger if it exists
    DROP TRIGGER IF EXISTS trigger_ensure_admin_school_id ON public.profiles;

    -- Create trigger to auto-set school_id on profile update
    CREATE TRIGGER trigger_ensure_admin_school_id
      BEFORE UPDATE ON public.profiles
      FOR EACH ROW
      WHEN (NEW.role = 'admin' AND NEW.school_id IS NULL)
      EXECUTE FUNCTION ensure_admin_school_id();
  END IF;
END;
$$;

-- =============================================
-- 4. FIX ANY PROBLEMATIC TRIGGERS
-- =============================================

-- Drop any triggers that might be accessing auth.users directly
DROP TRIGGER IF EXISTS on_auth_user_profile_created ON auth.users CASCADE;
DROP FUNCTION IF EXISTS public.handle_new_user() CASCADE;
DROP FUNCTION IF EXISTS public.handle_new_profile() CASCADE;

-- =============================================
-- 5. DROP CONFLICTING POLICIES IF THEY EXIST
-- =============================================

-- These policies might exist from earlier migrations and could be problematic
DROP POLICY IF EXISTS "Users can register profiles" ON public.profiles;
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
DROP POLICY IF EXISTS "Admins can view all profiles" ON public.profiles;

-- =============================================
-- 6. CREATE SAFE PROFILE RLS POLICIES
-- =============================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Users can view their own profile
CREATE POLICY "Users can view own profile"
  ON public.profiles FOR SELECT
  USING (id = auth.uid());

-- Users can update their own profile
CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE
  USING (id = auth.uid());

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'school_id'
  ) THEN
    -- Admins can view all profiles in their school
    CREATE POLICY "Admins can view school profiles"
      ON public.profiles FOR SELECT
      USING (
        school_id IN (SELECT school_id FROM public.profiles WHERE id = auth.uid()) OR
        (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin'
      );
  END IF;
END;
$$;

-- =============================================
-- 7. ENSURE PROFILE EXISTS ON INSERT (without accessing auth.users)
-- =============================================

-- Create a safe function that creates profile from JWT claims instead of auth.users
CREATE OR REPLACE FUNCTION public.create_profile_from_jwt()
RETURNS void AS $$
DECLARE
  v_user_id UUID;
  v_email TEXT;
BEGIN
  v_user_id := auth.uid();
  v_email := auth.jwt()->>'email';
  
  IF v_user_id IS NOT NULL AND v_email IS NOT NULL THEN
    INSERT INTO public.profiles (id, email, role)
    VALUES (v_user_id, v_email, 'student')
    ON CONFLICT (id) DO NOTHING;
  END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.create_profile_from_jwt TO authenticated;

-- =============================================
-- 8. NOTES
-- =============================================
-- After running this migration:
-- 1. Go to Supabase Dashboard → Settings → Database → Schema Cache → Clear Cache
-- 2. If you still see "permission denied" errors:
--    - Check browser console for detailed error message
--    - Verify admin profile has school_id: SELECT id, email, role, school_id FROM public.profiles WHERE role = 'admin' LIMIT 1;
--    - If school_id is NULL, manually update it or have admin log in again (AuthContext will set it)
-- 3. Test by navigating to SchoolAdmin dashboard
-- 4. If issues persist, check Supabase Logs for "permission denied" details
