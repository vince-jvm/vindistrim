-- Keep store RLS policies compatible with deployments where users.is_admin is text.

ALTER POLICY "Public read active stores" ON public.stores
  USING (
    is_active = true
    OR user_id = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.users
      WHERE users.id = auth.uid()
        AND (users.is_admin::text IN ('true', 't', '1') OR users.role IN ('admin', 'super_admin', 'super'))
    )
  );

ALTER POLICY "Store owners and admins insert stores" ON public.stores
  WITH CHECK (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.users
      WHERE users.id = auth.uid()
        AND (users.is_admin::text IN ('true', 't', '1') OR users.role IN ('admin', 'super_admin', 'super'))
    )
  );

ALTER POLICY "Store owners and admins update stores" ON public.stores
  USING (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.users
      WHERE users.id = auth.uid()
        AND (users.is_admin::text IN ('true', 't', '1') OR users.role IN ('admin', 'super_admin', 'super'))
    )
  )
  WITH CHECK (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.users
      WHERE users.id = auth.uid()
        AND (users.is_admin::text IN ('true', 't', '1') OR users.role IN ('admin', 'super_admin', 'super'))
    )
  );

ALTER POLICY "Store owners and admins delete stores" ON public.stores
  USING (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.users
      WHERE users.id = auth.uid()
        AND (users.is_admin::text IN ('true', 't', '1') OR users.role IN ('admin', 'super_admin', 'super'))
    )
  );