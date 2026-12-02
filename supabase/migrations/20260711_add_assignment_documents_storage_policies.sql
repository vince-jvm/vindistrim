-- Add assignment document storage bucket and secure storage policies
-- This migration is separate from the assignment visibility fix to avoid migration ordering and runtime conflicts.

-- Ensure the assignment-documents storage bucket exists and is publicly readable.
INSERT INTO storage.buckets (id, name, public)
VALUES ('assignment-documents', 'assignment-documents', true)
ON CONFLICT (id) DO UPDATE SET public = true;

-- Create storage access policies for assignment document uploads and access.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Authenticated upload assignment documents'
  ) THEN
    CREATE POLICY "Authenticated upload assignment documents"
      ON storage.objects FOR INSERT
      TO authenticated
      WITH CHECK (bucket_id = 'assignment-documents');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Authenticated update assignment documents'
  ) THEN
    CREATE POLICY "Authenticated update assignment documents"
      ON storage.objects FOR UPDATE
      TO authenticated
      USING (bucket_id = 'assignment-documents')
      WITH CHECK (bucket_id = 'assignment-documents');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Authenticated delete assignment documents'
  ) THEN
    CREATE POLICY "Authenticated delete assignment documents"
      ON storage.objects FOR DELETE
      TO authenticated
      USING (bucket_id = 'assignment-documents');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Public read assignment documents'
  ) THEN
    CREATE POLICY "Public read assignment documents"
      ON storage.objects FOR SELECT
      USING (bucket_id = 'assignment-documents');
  END IF;
END $$;
