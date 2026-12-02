-- Private storage and access rules for student assignment/test submissions.

INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('assignment-submissions', 'assignment-submissions', false, 52428800)
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = 52428800;

ALTER TABLE public.submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grades ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Teachers can view all submissions" ON public.submissions;
DROP POLICY IF EXISTS "Teachers can view submissions for their assignments" ON public.submissions;
CREATE POLICY "Teachers can view assigned submissions"
  ON public.submissions
  FOR SELECT
  TO authenticated
  USING (
    student_id = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.assignments a
      WHERE a.id = submissions.assignment_id
        AND a.teacher_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Students can update their own submissions before grading" ON public.submissions;
CREATE POLICY "Students can update pending submissions"
  ON public.submissions
  FOR UPDATE
  TO authenticated
  USING (student_id = auth.uid() AND COALESCE(status, 'submitted') <> 'graded')
  WITH CHECK (student_id = auth.uid() AND COALESCE(status, 'submitted') <> 'graded');

DROP POLICY IF EXISTS "Teachers can view all grades" ON public.grades;
DROP POLICY IF EXISTS "Students can view their own grades" ON public.grades;
CREATE POLICY "Students and assigned teachers can view grades"
  ON public.grades
  FOR SELECT
  TO authenticated
  USING (
    student_id = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.assignments a
      WHERE a.id = grades.assignment_id
        AND a.teacher_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Teachers can create grades" ON public.grades;
DROP POLICY IF EXISTS "Teachers can update grades" ON public.grades;
CREATE POLICY "Assigned teachers can manage grades"
  ON public.grades
  FOR INSERT
  TO authenticated
  WITH CHECK (
    teacher_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.assignments a
      WHERE a.id = grades.assignment_id
        AND a.teacher_id = auth.uid()
    )
  );

CREATE POLICY "Assigned teachers can update grades"
  ON public.grades
  FOR UPDATE
  TO authenticated
  USING (
    teacher_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.assignments a
      WHERE a.id = grades.assignment_id
        AND a.teacher_id = auth.uid()
    )
  )
  WITH CHECK (
    teacher_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.assignments a
      WHERE a.id = grades.assignment_id
        AND a.teacher_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Assignment submissions upload" ON storage.objects;
CREATE POLICY "Assignment submissions upload"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'assignment-submissions'
    AND (storage.foldername(name))[1] = 'submissions'
    AND (storage.foldername(name))[3] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Assignment submissions read" ON storage.objects;
CREATE POLICY "Assignment submissions read"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'assignment-submissions'
    AND (
      (storage.foldername(name))[3] = auth.uid()::text
      OR EXISTS (
        SELECT 1
        FROM public.assignments a
        WHERE a.id::text = (storage.foldername(name))[2]
          AND a.teacher_id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS "Assignment submissions update" ON storage.objects;
CREATE POLICY "Assignment submissions update"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'assignment-submissions'
    AND (storage.foldername(name))[3] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'assignment-submissions'
    AND (storage.foldername(name))[3] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Assignment submissions delete" ON storage.objects;
CREATE POLICY "Assignment submissions delete"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'assignment-submissions'
    AND (storage.foldername(name))[3] = auth.uid()::text
  );
