CREATE OR REPLACE FUNCTION public.is_super_admin(user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.users u
    WHERE u.id = user_id
      AND (
        coalesce(u.is_admin::text IN ('true', 't', '1'), false)
        OR u.role IN ('admin', 'super', 'super_admin')
      )
  )
  OR EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = user_id
      AND p.role IN ('super', 'super_admin')
  );
$$;

CREATE OR REPLACE FUNCTION public.is_school_admin_for_school(p_school_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
  SELECT p_school_id IS NOT NULL AND (
    public.is_super_admin(auth.uid())
    OR EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.role = 'admin'
        AND p.school_id = p_school_id
    )
    OR EXISTS (
      SELECT 1
      FROM public.schools s
      WHERE s.id = p_school_id
        AND (s.admin_id = auth.uid() OR s.owner_user_id = auth.uid())
    )
    OR EXISTS (
      SELECT 1
      FROM public.school_admins sa
      WHERE sa.school_id = p_school_id
        AND sa.user_id = auth.uid()
        AND coalesce(sa.is_active, true)
    )
  );
$$;

DROP POLICY IF EXISTS enrollments_select_admin ON public.class_enrollments;
CREATE POLICY enrollments_select_admin ON public.class_enrollments
  FOR SELECT
  TO authenticated
  USING (
    public.is_super_admin(auth.uid())
    OR class_id IN (
      SELECT c.id
      FROM public.classes c
      WHERE public.is_school_admin_for_school(c.school_id)
    )
  );
