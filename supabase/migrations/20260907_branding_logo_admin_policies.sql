-- Allow platform admins to replace the public Vindistream logo.
-- Supabase Dashboard uploads should use the fixed object path: branding/logo

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'store-logo',
  'store-logo',
  true,
  2097152,
  ARRAY['image/png', 'image/jpeg', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = true,
  file_size_limit = 2097152,
  allowed_mime_types = ARRAY['image/png', 'image/jpeg', 'image/webp'];

DROP POLICY IF EXISTS "Public read store logos" ON storage.objects;
CREATE POLICY "Public read store logos"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'store-logo');

DROP POLICY IF EXISTS "Admins upload store logos" ON storage.objects;
CREATE POLICY "Admins upload store logos"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'store-logo'
    AND EXISTS (
      SELECT 1 FROM public.users
      WHERE users.id = auth.uid()
        AND users.role IN ('admin', 'super_admin', 'super')
    )
  );

DROP POLICY IF EXISTS "Admins update store logos" ON storage.objects;
CREATE POLICY "Admins update store logos"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'store-logo'
    AND EXISTS (
      SELECT 1 FROM public.users
      WHERE users.id = auth.uid()
        AND users.role IN ('admin', 'super_admin', 'super')
    )
  )
  WITH CHECK (bucket_id = 'store-logo');

DROP POLICY IF EXISTS "Admins delete store logos" ON storage.objects;
CREATE POLICY "Admins delete store logos"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'store-logo'
    AND EXISTS (
      SELECT 1 FROM public.users
      WHERE users.id = auth.uid()
        AND users.role IN ('admin', 'super_admin', 'super')
    )
  );

ALTER TABLE public.store_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read branding settings" ON public.store_settings;
CREATE POLICY "Public read branding settings"
  ON public.store_settings FOR SELECT
  USING (key LIKE 'branding_%');

DROP POLICY IF EXISTS "Admins insert branding settings" ON public.store_settings;
CREATE POLICY "Admins insert branding settings"
  ON public.store_settings FOR INSERT
  TO authenticated
  WITH CHECK (
    key LIKE 'branding_%'
    AND EXISTS (
      SELECT 1 FROM public.users
      WHERE users.id = auth.uid()
        AND users.role IN ('admin', 'super_admin', 'super')
    )
  );

DROP POLICY IF EXISTS "Admins update branding settings" ON public.store_settings;
CREATE POLICY "Admins update branding settings"
  ON public.store_settings FOR UPDATE
  TO authenticated
  USING (
    key LIKE 'branding_%'
    AND EXISTS (
      SELECT 1 FROM public.users
      WHERE users.id = auth.uid()
        AND users.role IN ('admin', 'super_admin', 'super')
    )
  )
  WITH CHECK (key LIKE 'branding_%');

DROP POLICY IF EXISTS "Admins delete branding settings" ON public.store_settings;
CREATE POLICY "Admins delete branding settings"
  ON public.store_settings FOR DELETE
  TO authenticated
  USING (
    key LIKE 'branding_%'
    AND EXISTS (
      SELECT 1 FROM public.users
      WHERE users.id = auth.uid()
        AND users.role IN ('admin', 'super_admin', 'super')
    )
  );
