-- Prevent profiles RLS policies from recursively evaluating is_super_admin().
CREATE OR REPLACE FUNCTION public.is_super_admin(user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = user_id
      AND role IN ('super', 'super_admin')
  );
$$;

DROP POLICY IF EXISTS "profile_select_own" ON public.profiles;
DROP POLICY IF EXISTS "profile_select_school_teachers" ON public.profiles;
DROP POLICY IF EXISTS "profile_select_teachers_public" ON public.profiles;

CREATE POLICY "profile_select_own" ON public.profiles
  FOR SELECT
  TO authenticated
  USING (auth.uid() = id OR public.is_super_admin(auth.uid()));

CREATE POLICY "profile_select_school_teachers" ON public.profiles
  FOR SELECT
  TO authenticated
  USING (role = 'teacher' OR public.is_super_admin(auth.uid()));

CREATE POLICY "profile_select_teachers_public" ON public.profiles
  FOR SELECT
  TO authenticated
  USING (role = 'teacher' OR public.is_super_admin(auth.uid()));
