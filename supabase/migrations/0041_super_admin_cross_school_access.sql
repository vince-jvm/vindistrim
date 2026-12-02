-- Allow super admins to manage schools and all school members across the platform
-- This migration adds safe super-admin policies and keeps existing school-admin access intact.

CREATE OR REPLACE FUNCTION public.is_super_admin(user_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = user_id
      AND p.role = 'super'
  );
$$;

-- Schools: super admins can read and update all schools.
DROP POLICY IF EXISTS "schools_select_all" ON public.schools;
DROP POLICY IF EXISTS "schools_insert_own" ON public.schools;
DROP POLICY IF EXISTS "schools_update_own" ON public.schools;

CREATE POLICY "schools_select_all" ON public.schools
  FOR SELECT
  USING (true);

DO $$
DECLARE
  has_admin_id boolean;
  has_owner_user_id boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'schools'
      AND column_name = 'admin_id'
  ) INTO has_admin_id;

  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'schools'
      AND column_name = 'owner_user_id'
  ) INTO has_owner_user_id;

  IF has_admin_id AND has_owner_user_id THEN
    CREATE POLICY "schools_insert_own" ON public.schools
      FOR INSERT
      WITH CHECK (public.is_super_admin(auth.uid()) OR admin_id = auth.uid() OR owner_user_id = auth.uid());

    CREATE POLICY "schools_update_own" ON public.schools
      FOR UPDATE
      USING (public.is_super_admin(auth.uid()) OR admin_id = auth.uid() OR owner_user_id = auth.uid());
  ELSIF has_admin_id THEN
    CREATE POLICY "schools_insert_own" ON public.schools
      FOR INSERT
      WITH CHECK (public.is_super_admin(auth.uid()) OR admin_id = auth.uid());

    CREATE POLICY "schools_update_own" ON public.schools
      FOR UPDATE
      USING (public.is_super_admin(auth.uid()) OR admin_id = auth.uid());
  ELSIF has_owner_user_id THEN
    CREATE POLICY "schools_insert_own" ON public.schools
      FOR INSERT
      WITH CHECK (public.is_super_admin(auth.uid()) OR owner_user_id = auth.uid());

    CREATE POLICY "schools_update_own" ON public.schools
      FOR UPDATE
      USING (public.is_super_admin(auth.uid()) OR owner_user_id = auth.uid());
  END IF;
END;
$$;

-- Profiles: super admins can view and update all profiles.
DROP POLICY IF EXISTS "profile_select_own" ON public.profiles;
DROP POLICY IF EXISTS "profile_select_school_teachers" ON public.profiles;
DROP POLICY IF EXISTS "profile_select_teachers_public" ON public.profiles;
DROP POLICY IF EXISTS "profile_insert_own" ON public.profiles;
DROP POLICY IF EXISTS "profile_update_own" ON public.profiles;

CREATE POLICY "profile_select_own" ON public.profiles
  FOR SELECT
  USING (auth.uid() = id OR public.is_super_admin(auth.uid()));

CREATE POLICY "profile_select_school_teachers" ON public.profiles
  FOR SELECT
  USING (
    public.is_super_admin(auth.uid())
    OR (role = 'teacher' AND school_id IN (
      SELECT school_id FROM public.school_admins WHERE user_id = auth.uid() AND COALESCE(is_active, true) = true
    ))
    OR role = 'teacher'
  );

CREATE POLICY "profile_select_teachers_public" ON public.profiles
  FOR SELECT
  USING (public.is_super_admin(auth.uid()) OR role = 'teacher');

CREATE POLICY "profile_insert_own" ON public.profiles
  FOR INSERT
  WITH CHECK (auth.uid() = id OR public.is_super_admin(auth.uid()));

CREATE POLICY "profile_update_own" ON public.profiles
  FOR UPDATE
  USING (auth.uid() = id OR public.is_super_admin(auth.uid()));

-- School admins: super admins can manage all school-admin links.
DROP POLICY IF EXISTS "school_admins_select_all" ON public.school_admins;
DROP POLICY IF EXISTS "school_admins_insert" ON public.school_admins;
DROP POLICY IF EXISTS "school_admins_update" ON public.school_admins;

CREATE POLICY "school_admins_select_all" ON public.school_admins
  FOR SELECT
  USING (public.is_super_admin(auth.uid()) OR user_id = auth.uid());

CREATE POLICY "school_admins_insert" ON public.school_admins
  FOR INSERT
  WITH CHECK (public.is_super_admin(auth.uid()) OR user_id = auth.uid());

CREATE POLICY "school_admins_update" ON public.school_admins
  FOR UPDATE
  USING (public.is_super_admin(auth.uid()) OR user_id = auth.uid());

-- Student profiles: super admins can manage all students.
DROP POLICY IF EXISTS "student_profiles_select_all" ON public.student_profiles;
DROP POLICY IF EXISTS "student_profiles_insert" ON public.student_profiles;
DROP POLICY IF EXISTS "student_profiles_update" ON public.student_profiles;

CREATE POLICY "student_profiles_select_all" ON public.student_profiles
  FOR SELECT
  USING (public.is_super_admin(auth.uid()) OR user_id = auth.uid());

CREATE POLICY "student_profiles_insert" ON public.student_profiles
  FOR INSERT
  WITH CHECK (public.is_super_admin(auth.uid()) OR user_id = auth.uid());

CREATE POLICY "student_profiles_update" ON public.student_profiles
  FOR UPDATE
  USING (public.is_super_admin(auth.uid()) OR user_id = auth.uid());

-- Student-parent links: super admins can manage all parent links.
DROP POLICY IF EXISTS "student_parents_select_all" ON public.student_parents;
DROP POLICY IF EXISTS "student_parents_insert" ON public.student_parents;
DROP POLICY IF EXISTS "student_parents_update" ON public.student_parents;

CREATE POLICY "student_parents_select_all" ON public.student_parents
  FOR SELECT
  USING (public.is_super_admin(auth.uid()) OR parent_user_id = auth.uid());

CREATE POLICY "student_parents_insert" ON public.student_parents
  FOR INSERT
  WITH CHECK (public.is_super_admin(auth.uid()) OR parent_user_id = auth.uid());

CREATE POLICY "student_parents_update" ON public.student_parents
  FOR UPDATE
  USING (public.is_super_admin(auth.uid()) OR parent_user_id = auth.uid());
