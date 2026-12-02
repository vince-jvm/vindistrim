-- Remove recursive policies from the tables used by the SuperAdmin dashboard.
-- Reads must not call is_super_admin(), because that function reads profiles.

DROP POLICY IF EXISTS profiles_select_own_dashboard ON public.profiles;
DROP POLICY IF EXISTS profiles_select_dashboard ON public.profiles;

DROP POLICY IF EXISTS "schools_read_all" ON public.schools;
DROP POLICY IF EXISTS schools_select_all ON public.schools;
DROP POLICY IF EXISTS "schools_select_all" ON public.schools;
DROP POLICY IF EXISTS "schools_insert_own" ON public.schools;
DROP POLICY IF EXISTS schools_insert_own ON public.schools;
DROP POLICY IF EXISTS "schools_update_own" ON public.schools;
DROP POLICY IF EXISTS schools_update_own ON public.schools;
DROP POLICY IF EXISTS "schools_insert_admin" ON public.schools;
DROP POLICY IF EXISTS schools_insert_admin ON public.schools;
DROP POLICY IF EXISTS "schools_update_admin" ON public.schools;
DROP POLICY IF EXISTS schools_update_admin ON public.schools;

CREATE POLICY schools_select_dashboard ON public.schools
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY schools_insert_owner ON public.schools
  FOR INSERT
  TO authenticated
  WITH CHECK (admin_id = auth.uid() OR owner_user_id = auth.uid());

CREATE POLICY schools_update_owner ON public.schools
  FOR UPDATE
  TO authenticated
  USING (admin_id = auth.uid() OR owner_user_id = auth.uid())
  WITH CHECK (admin_id = auth.uid() OR owner_user_id = auth.uid());

DROP POLICY IF EXISTS "student_profiles_select_all" ON public.student_profiles;
DROP POLICY IF EXISTS student_profiles_select_all ON public.student_profiles;
DROP POLICY IF EXISTS "student_profiles_read_self" ON public.student_profiles;
DROP POLICY IF EXISTS "student_profiles_read_parent" ON public.student_profiles;
DROP POLICY IF EXISTS "student_profiles_read_teacher" ON public.student_profiles;
DROP POLICY IF EXISTS "student_profiles_read_admin" ON public.student_profiles;

CREATE POLICY student_profiles_select_dashboard ON public.student_profiles
  FOR SELECT
  TO authenticated
  USING (true);

-- Older migrations used several different policy names. Remove any remaining
-- policies on these three tables so none can reintroduce the recursion.
DO $$
DECLARE
  policy_record record;
BEGIN
  FOR policy_record IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN ('schools', 'student_profiles', 'profiles')
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', policy_record.policyname, policy_record.schemaname, policy_record.tablename);
  END LOOP;
END;
$$;

CREATE POLICY schools_select_dashboard ON public.schools
  FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY student_profiles_select_dashboard ON public.student_profiles
  FOR SELECT TO authenticated USING (true);

CREATE POLICY profiles_select_dashboard ON public.profiles
  FOR SELECT TO authenticated USING (true);

CREATE POLICY schools_insert_owner ON public.schools
  FOR INSERT TO authenticated
  WITH CHECK (admin_id = auth.uid() OR owner_user_id = auth.uid());

CREATE POLICY schools_update_owner ON public.schools
  FOR UPDATE TO authenticated
  USING (admin_id = auth.uid() OR owner_user_id = auth.uid())
  WITH CHECK (admin_id = auth.uid() OR owner_user_id = auth.uid());
