-- Fix school visibility and inserts for the Vindistream schema.
-- This migration is safe to run after the existing school RLS migrations.

CREATE OR REPLACE FUNCTION public.is_super_admin(user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.users
    WHERE id = user_id
      AND role IN ('super', 'super_admin')
  );
$$;

DROP POLICY IF EXISTS "schools_read_all" ON public.schools;
DROP POLICY IF EXISTS schools_select_all ON public.schools;
DROP POLICY IF EXISTS schools_insert_admin ON public.schools;
DROP POLICY IF EXISTS schools_insert_own ON public.schools;
DROP POLICY IF EXISTS schools_update_admin ON public.schools;
DROP POLICY IF EXISTS schools_update_own ON public.schools;

CREATE POLICY schools_select_all ON public.schools
  FOR SELECT
  TO public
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
    CREATE POLICY schools_insert_admin ON public.schools
      FOR INSERT
      TO authenticated
      WITH CHECK (
        public.is_super_admin(auth.uid())
        OR admin_id = auth.uid()
        OR owner_user_id = auth.uid()
      );

    CREATE POLICY schools_update_admin ON public.schools
      FOR UPDATE
      TO authenticated
      USING (
        public.is_super_admin(auth.uid())
        OR admin_id = auth.uid()
        OR owner_user_id = auth.uid()
      )
      WITH CHECK (
        public.is_super_admin(auth.uid())
        OR admin_id = auth.uid()
        OR owner_user_id = auth.uid()
      );
  ELSIF has_admin_id THEN
    CREATE POLICY schools_insert_admin ON public.schools
      FOR INSERT
      TO authenticated
      WITH CHECK (public.is_super_admin(auth.uid()) OR admin_id = auth.uid());

    CREATE POLICY schools_update_admin ON public.schools
      FOR UPDATE
      TO authenticated
      USING (public.is_super_admin(auth.uid()) OR admin_id = auth.uid())
      WITH CHECK (public.is_super_admin(auth.uid()) OR admin_id = auth.uid());
  ELSIF has_owner_user_id THEN
    CREATE POLICY schools_insert_admin ON public.schools
      FOR INSERT
      TO authenticated
      WITH CHECK (public.is_super_admin(auth.uid()) OR owner_user_id = auth.uid());

    CREATE POLICY schools_update_admin ON public.schools
      FOR UPDATE
      TO authenticated
      USING (public.is_super_admin(auth.uid()) OR owner_user_id = auth.uid())
      WITH CHECK (public.is_super_admin(auth.uid()) OR owner_user_id = auth.uid());
  END IF;
END;
$$;

GRANT SELECT ON public.schools TO anon, authenticated;
GRANT INSERT, UPDATE ON public.schools TO authenticated;
