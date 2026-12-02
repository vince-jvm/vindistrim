-- Allow the Superadmin dashboard to load all students and teachers.
-- This policy does not call is_super_admin(), so it cannot recurse through profiles.

DROP POLICY IF EXISTS profiles_select_own_dashboard ON public.profiles;
DROP POLICY IF EXISTS profiles_select_dashboard ON public.profiles;
DROP POLICY IF EXISTS "profile_select_own" ON public.profiles;
DROP POLICY IF EXISTS "profile_select_school_teachers" ON public.profiles;
DROP POLICY IF EXISTS "profile_select_teachers_public" ON public.profiles;

CREATE POLICY profiles_select_dashboard ON public.profiles
  FOR SELECT
  TO authenticated
  USING (true);
