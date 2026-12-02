-- Make the global privacy policy publicly readable and admin-editable.
-- The existing system_policies table stores the content by policy_type.

ALTER TABLE public.system_policies ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS system_policies_public_privacy_read ON public.system_policies;
DROP POLICY IF EXISTS system_policies_admin_insert ON public.system_policies;
DROP POLICY IF EXISTS system_policies_admin_update ON public.system_policies;

CREATE POLICY system_policies_public_privacy_read
  ON public.system_policies
  FOR SELECT
  TO anon, authenticated
  USING (policy_type = 'privacy_policy');

CREATE POLICY system_policies_admin_insert
  ON public.system_policies
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.users
      WHERE id = auth.uid()
        AND (is_admin = true OR role = 'admin')
    )
  );

CREATE POLICY system_policies_admin_update
  ON public.system_policies
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.users
      WHERE id = auth.uid()
        AND (is_admin = true OR role = 'admin')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.users
      WHERE id = auth.uid()
        AND (is_admin = true OR role = 'admin')
    )
  );

GRANT SELECT ON public.system_policies TO anon, authenticated;
GRANT INSERT, UPDATE ON public.system_policies TO authenticated;
