-- Allow store owners to upload public store logos to their own storage folder.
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

DROP POLICY IF EXISTS "Store owners upload own logos" ON storage.objects;
CREATE POLICY "Store owners upload own logos"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'store-logo'
    AND (storage.foldername(name))[1] = 'stores'
    AND (storage.foldername(name))[2] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Store owners update own logos" ON storage.objects;
CREATE POLICY "Store owners update own logos"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'store-logo'
    AND (storage.foldername(name))[1] = 'stores'
    AND (storage.foldername(name))[2] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'store-logo'
    AND (storage.foldername(name))[1] = 'stores'
    AND (storage.foldername(name))[2] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Store owners delete own logos" ON storage.objects;
CREATE POLICY "Store owners delete own logos"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'store-logo'
    AND (storage.foldername(name))[1] = 'stores'
    AND (storage.foldername(name))[2] = auth.uid()::text
  );
