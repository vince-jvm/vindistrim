-- The Vindi-Edu dashboard uses the main Vindistream session bridge.
-- Its Vindi-Edu Supabase client therefore uses the anon JWT, not a Vindi-Edu JWT.
-- Allow the dashboard's read-only profile query to work with that client.

DROP POLICY IF EXISTS profiles_select_dashboard ON public.profiles;
DROP POLICY IF EXISTS profiles_select_anon_dashboard ON public.profiles;

CREATE POLICY profiles_select_anon_dashboard ON public.profiles
  FOR SELECT
  TO anon, authenticated
  USING (true);

GRANT SELECT ON public.profiles TO anon, authenticated;
