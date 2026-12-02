-- Video uploads: make sure both video buckets accept large videos and that signed-in users can
-- write to them, even if earlier bucket migrations were skipped.
--   channel-video  : videos uploaded from a channel's video library
--   channel-videos : stream recordings and uploads from the unified video storage service
-- A Supabase storage upload that violates a policy is reported to the browser as HTTP 400
-- ("new row violates row-level security policy"), which is what a missing policy looks like.

INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES
  ('channel-video', 'channel-video', true, 524288000),
  ('channel-videos', 'channel-videos', true, 524288000)
ON CONFLICT (id) DO UPDATE
  SET public = true,
      file_size_limit = 524288000,
      allowed_mime_types = NULL;

DO $$
DECLARE
  bucket text;
BEGIN
  FOREACH bucket IN ARRAY ARRAY['channel-video', 'channel-videos'] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = ('Authenticated upload ' || bucket)
    ) THEN
      EXECUTE format(
        'CREATE POLICY %I ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = %L)',
        'Authenticated upload ' || bucket, bucket);
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = ('Authenticated update ' || bucket)
    ) THEN
      EXECUTE format(
        'CREATE POLICY %I ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = %L) WITH CHECK (bucket_id = %L)',
        'Authenticated update ' || bucket, bucket, bucket);
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = ('Authenticated delete ' || bucket)
    ) THEN
      EXECUTE format(
        'CREATE POLICY %I ON storage.objects FOR DELETE TO authenticated USING (bucket_id = %L)',
        'Authenticated delete ' || bucket, bucket);
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = ('Public read ' || bucket)
    ) THEN
      EXECUTE format(
        'CREATE POLICY %I ON storage.objects FOR SELECT USING (bucket_id = %L)',
        'Public read ' || bucket, bucket);
    END IF;
  END LOOP;
END $$;

-- Metadata columns used by the upload code (no-op when already present).
ALTER TABLE public.channel_videos
  ADD COLUMN IF NOT EXISTS storage_path text,
  ADD COLUMN IF NOT EXISTS thumbnail_path text,
  ADD COLUMN IF NOT EXISTS file_size_bytes bigint,
  ADD COLUMN IF NOT EXISTS mime_type text,
  ADD COLUMN IF NOT EXISTS upload_status text NOT NULL DEFAULT 'ready',
  ADD COLUMN IF NOT EXISTS uploaded_at timestamptz;

NOTIFY pgrst, 'reload schema';
