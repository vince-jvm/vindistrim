-- Fix RLS Policies for Announcements and Invitations
-- This migration cleans up conflicting policies and ensures proper access

-- =============================================
-- 1. FIX ANNOUNCEMENTS_EXTENDED RLS POLICIES
-- =============================================
-- Drop all existing policies to avoid conflicts
DROP POLICY IF EXISTS "Announcements are viewable by school members" ON public.announcements_extended;
DROP POLICY IF EXISTS "Only admins can create announcements" ON public.announcements_extended;
DROP POLICY IF EXISTS "Admins can update their announcements" ON public.announcements_extended;
DROP POLICY IF EXISTS "Admins can delete their announcements" ON public.announcements_extended;

-- Recreate with clear, working policies
-- SELECT: School members can view announcements in their school
CREATE POLICY "announcements_select_by_school_members"
  ON public.announcements_extended FOR SELECT
  USING (
    school_id IN (SELECT school_id FROM public.profiles WHERE id = auth.uid() AND school_id IS NOT NULL)
  );

-- INSERT: Only school admins can create announcements
CREATE POLICY "announcements_insert_by_admin"
  ON public.announcements_extended FOR INSERT
  WITH CHECK (
    posted_by = auth.uid() AND
    school_id = (SELECT COALESCE(school_id, NULL) FROM public.profiles WHERE id = auth.uid()) AND
    school_id IS NOT NULL AND
    (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin'
  );

-- UPDATE: Only the poster (admin) can update their announcements
CREATE POLICY "announcements_update_by_poster"
  ON public.announcements_extended FOR UPDATE
  USING (
    posted_by = auth.uid() AND
    (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin'
  );

-- DELETE: Only the poster (admin) can delete their announcements
CREATE POLICY "announcements_delete_by_poster"
  ON public.announcements_extended FOR DELETE
  USING (
    posted_by = auth.uid() AND
    (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin'
  );

-- =============================================
-- 2. FIX INVITATIONS RLS POLICIES
-- =============================================
DO $$
BEGIN
  IF to_regclass('public.invitations') IS NOT NULL THEN
    -- Drop all existing policies
    DROP POLICY IF EXISTS "Admins can create invitations" ON public.invitations;
    DROP POLICY IF EXISTS "Users can view invitations sent to them" ON public.invitations;

    -- Recreate with clear, working policies
    -- SELECT: Users can view invitations sent to them, Admins can view all invitations in their school
    CREATE POLICY "invitations_select_for_recipient"
      ON public.invitations FOR SELECT
      USING (
        email = (SELECT email FROM public.profiles WHERE id = auth.uid()) OR
        (
          school_id = (SELECT school_id FROM public.profiles WHERE id = auth.uid()) AND
          (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin' AND
          (SELECT school_id FROM public.profiles WHERE id = auth.uid()) IS NOT NULL
        )
      );

    -- INSERT: Only school admins can create invitations
    CREATE POLICY "invitations_insert_by_admin"
      ON public.invitations FOR INSERT
      WITH CHECK (
        invited_by = auth.uid() AND
        school_id = (SELECT COALESCE(school_id, NULL) FROM public.profiles WHERE id = auth.uid()) AND
        school_id IS NOT NULL AND
        (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin'
      );

    -- UPDATE: Admins can update invitations in their school
    CREATE POLICY "invitations_update_by_admin"
      ON public.invitations FOR UPDATE
      USING (
        school_id = (SELECT school_id FROM public.profiles WHERE id = auth.uid()) AND
        (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin'
      );
  END IF;
END $$;

-- =============================================
-- 3. VERIFY SCHOOL_ID IS SET ON PROFILES
-- =============================================
-- This function ensures admin users have school_id set when they log in
-- (This is also handled by AuthContext, but having it in DB adds safety)
CREATE OR REPLACE FUNCTION public.ensure_admin_school_id()
RETURNS TRIGGER AS $$
BEGIN
  -- If this is an admin profile and school_id is null, try to set it
  IF NEW.role = 'admin' AND NEW.school_id IS NULL THEN
    SELECT id INTO NEW.school_id FROM public.schools WHERE admin_id = NEW.id LIMIT 1;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_ensure_admin_school_id ON public.profiles;
CREATE TRIGGER trigger_ensure_admin_school_id
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION ensure_admin_school_id();

GRANT EXECUTE ON FUNCTION public.ensure_admin_school_id TO authenticated;

-- =============================================
-- 4. NOTES FOR IMPLEMENTATION
-- =============================================
-- After running this migration in Supabase:
-- 1. Go to Settings → Database → Schema Cache → Clear Cache (if available)
-- 2. Test creating an announcement - should now work for admins
-- 3. Test inviting a teacher/parent - should now work for admins
-- 4. If still getting errors, verify that the admin's profile has school_id set
--    by running: SELECT id, email, role, school_id FROM public.profiles 
--                WHERE role = 'admin' LIMIT 5;
