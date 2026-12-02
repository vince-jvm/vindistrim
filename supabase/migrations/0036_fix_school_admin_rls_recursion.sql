-- Fix recursive RLS policies around schools and school_admins
-- This removes self-referential policy checks and uses safe helper functions.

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

CREATE OR REPLACE FUNCTION public.user_is_school_admin_for_school(user_id uuid, school_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.school_admins sa
    WHERE sa.user_id = user_id
      AND sa.school_id = school_id
      AND COALESCE(sa.is_active, true) = true
  );
$$;

-- Drop the recursive school_admins policies if they exist.
DROP POLICY IF EXISTS "school_admins_read" ON public.school_admins;
DROP POLICY IF EXISTS "school_admins_insert" ON public.school_admins;
DROP POLICY IF EXISTS "school_admins_update" ON public.school_admins;

-- Recreate the policies without referencing school_admins from inside school_admins policies.
CREATE POLICY "school_admins_select" ON public.school_admins
  FOR SELECT
  USING (
    user_id = auth.uid()
    OR public.is_super_admin(auth.uid())
    OR public.user_is_school_admin_for_school(auth.uid(), school_id)
  );

CREATE POLICY "school_admins_insert" ON public.school_admins
  FOR INSERT
  WITH CHECK (
    user_id = auth.uid()
    OR public.is_super_admin(auth.uid())
  );

CREATE POLICY "school_admins_update" ON public.school_admins
  FOR UPDATE
  USING (
    user_id = auth.uid()
    OR public.is_super_admin(auth.uid())
    OR public.user_is_school_admin_for_school(auth.uid(), school_id)
  );

-- Recreate school policies using safe checks that do not recurse through school_admins.
DROP POLICY IF EXISTS "schools_read_all" ON public.schools;
DROP POLICY IF EXISTS "schools_insert_admin" ON public.schools;
DROP POLICY IF EXISTS "schools_update_admin" ON public.schools;

CREATE POLICY "schools_read_all" ON public.schools
  FOR SELECT
  USING (true);

DO $$
DECLARE
  has_admin_id boolean;
  has_owner_user_id boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'schools'
      AND column_name = 'admin_id'
  ) INTO has_admin_id;

  SELECT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'schools'
      AND column_name = 'owner_user_id'
  ) INTO has_owner_user_id;

  DROP POLICY IF EXISTS "schools_insert_admin" ON public.schools;
  IF has_admin_id AND has_owner_user_id THEN
    CREATE POLICY "schools_insert_admin" ON public.schools
      FOR INSERT
      WITH CHECK (
        public.is_super_admin(auth.uid())
        OR admin_id = auth.uid()
        OR owner_user_id = auth.uid()
      );
  ELSIF has_admin_id THEN
    CREATE POLICY "schools_insert_admin" ON public.schools
      FOR INSERT
      WITH CHECK (
        public.is_super_admin(auth.uid())
        OR admin_id = auth.uid()
      );
  ELSIF has_owner_user_id THEN
    CREATE POLICY "schools_insert_admin" ON public.schools
      FOR INSERT
      WITH CHECK (
        public.is_super_admin(auth.uid())
        OR owner_user_id = auth.uid()
      );
  ELSE
    CREATE POLICY "schools_insert_admin" ON public.schools
      FOR INSERT
      WITH CHECK (
        public.is_super_admin(auth.uid())
      );
  END IF;

  DROP POLICY IF EXISTS "schools_update_admin" ON public.schools;
  IF has_admin_id AND has_owner_user_id THEN
    CREATE POLICY "schools_update_admin" ON public.schools
      FOR UPDATE
      USING (
        public.is_super_admin(auth.uid())
        OR admin_id = auth.uid()
        OR owner_user_id = auth.uid()
      );
  ELSIF has_admin_id THEN
    CREATE POLICY "schools_update_admin" ON public.schools
      FOR UPDATE
      USING (
        public.is_super_admin(auth.uid())
        OR admin_id = auth.uid()
      );
  ELSIF has_owner_user_id THEN
    CREATE POLICY "schools_update_admin" ON public.schools
      FOR UPDATE
      USING (
        public.is_super_admin(auth.uid())
        OR owner_user_id = auth.uid()
      );
  ELSE
    CREATE POLICY "schools_update_admin" ON public.schools
      FOR UPDATE
      USING (
        public.is_super_admin(auth.uid())
      );
  END IF;
END;
$$;

