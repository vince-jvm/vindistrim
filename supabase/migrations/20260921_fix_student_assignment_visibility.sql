-- Fix RLS policies to allow students to view assignments and submit

-- Drop existing restrictive policies if they exist
DROP POLICY IF EXISTS "Teachers can view all their assignments" ON assignments;
DROP POLICY IF EXISTS "Students can view all assignments" ON assignments;
DROP POLICY IF EXISTS "Students can view assignments" ON assignments;

-- Create permissive policies for assignments
-- Students can view all assignments
CREATE POLICY "Students can view assignments"
  ON assignments
  FOR SELECT
  USING (auth.role() = 'authenticated');

-- Drop existing submission policies to recreate them correctly
DROP POLICY IF EXISTS "Students can view their own submissions" ON submissions;
DROP POLICY IF EXISTS "Teachers can view all submissions" ON submissions;
DROP POLICY IF EXISTS "Teachers can view submissions for their assignments" ON submissions;
DROP POLICY IF EXISTS "Students can create submissions" ON submissions;
DROP POLICY IF EXISTS "Students can insert submissions" ON submissions;

-- Recreate submission policies with proper access control
-- Students can view their own submissions
CREATE POLICY "Students can view their own submissions"
  ON submissions
  FOR SELECT
  USING (auth.uid() = student_id);

-- Teachers can view submissions for their assignments
CREATE POLICY "Teachers can view submissions for their assignments"
  ON submissions
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM assignments 
      WHERE assignments.id = submissions.assignment_id 
      AND assignments.teacher_id = auth.uid()
    )
  );

-- Students can create submissions
CREATE POLICY "Students can create submissions"
  ON submissions
  FOR INSERT
  WITH CHECK (auth.uid() = student_id);

-- Students can update their own submissions before grading
DROP POLICY IF EXISTS "Students can update their own submissions before grading" ON submissions;
CREATE POLICY "Students can update their own submissions before grading"
  ON submissions
  FOR UPDATE
  USING (auth.uid() = student_id AND status = 'submitted')
  WITH CHECK (auth.uid() = student_id AND status = 'submitted');

-- Drop and recreate notification policies
DROP POLICY IF EXISTS "Users can insert notifications" ON notifications;
DROP POLICY IF EXISTS "Users can view their own notifications" ON notifications;
DROP POLICY IF EXISTS "Users can mark notifications as read" ON notifications;
DROP POLICY IF EXISTS "System can insert notifications" ON notifications;

-- Recreate notification policies
CREATE POLICY "Users can view their own notifications"
  ON notifications
  FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can mark notifications as read"
  ON notifications
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "System can insert notifications"
  ON notifications
  FOR INSERT
  WITH CHECK (true);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_submissions_student_assignment ON submissions(student_id, assignment_id);
CREATE INDEX IF NOT EXISTS idx_assignments_authenticated_view ON assignments(id);

-- Ensure assignment documents storage bucket exists for student uploads
INSERT INTO storage.buckets (id, name, public)
VALUES ('assignment-documents', 'assignment-documents', true)
ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public;

-- Create storage access policies for assignment document uploads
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

