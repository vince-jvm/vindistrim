-- Ensure authenticated TUS uploads are permitted in both video buckets.
DO $$
DECLARE
  bucket text;
BEGIN
  FOREACH bucket IN ARRAY ARRAY['channel-video', 'channel-videos'] LOOP
    EXECUTE format(
      'DROP POLICY IF EXISTS %I ON storage.objects',
      'Authenticated upload ' || bucket
    );
    EXECUTE format(
      'CREATE POLICY %I ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = %L)',
      'Authenticated upload ' || bucket,
      bucket
    );
  END LOOP;
END $$;
