-- Create assignments system tables for teacher uploads, student submissions, and grading

CREATE TABLE IF NOT EXISTS public.class_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  teacher_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  instructions text,
  assignment_file_path text,
  file_type text,
  due_date timestamptz,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.assignment_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id uuid NOT NULL REFERENCES public.class_assignments(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  submission_file_path text,
  file_type text,
  submitted_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  UNIQUE(assignment_id, student_id)
);

CREATE TABLE IF NOT EXISTS public.assignment_grades (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id uuid NOT NULL REFERENCES public.assignment_submissions(id) ON DELETE CASCADE,
  teacher_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  grade numeric(5,2),
  max_grade numeric(5,2) DEFAULT 100,
  feedback text,
  graded_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  UNIQUE(submission_id)
);

CREATE TABLE IF NOT EXISTS public.student_academic_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  assignment_id uuid REFERENCES public.class_assignments(id) ON DELETE SET NULL,
  grade numeric(5,2),
  max_grade numeric(5,2) DEFAULT 100,
  submission_id uuid REFERENCES public.assignment_submissions(id) ON DELETE SET NULL,
  grade_date timestamptz,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.ai_assignment_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  assignment_id uuid REFERENCES public.class_assignments(id) ON DELETE SET NULL,
  title text,
  description text,
  content text,
  ai_response text,
  attempt_type text DEFAULT 'assignment_writer',
  status text DEFAULT 'completed',
  tokens_used integer,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_class_assignments_class_id ON public.class_assignments(class_id);
CREATE INDEX IF NOT EXISTS idx_class_assignments_teacher_id ON public.class_assignments(teacher_id);
CREATE INDEX IF NOT EXISTS idx_assignment_submissions_assignment_id ON public.assignment_submissions(assignment_id);
CREATE INDEX IF NOT EXISTS idx_assignment_submissions_student_id ON public.assignment_submissions(student_id);
CREATE INDEX IF NOT EXISTS idx_assignment_grades_submission_id ON public.assignment_grades(submission_id);
CREATE INDEX IF NOT EXISTS idx_assignment_grades_teacher_id ON public.assignment_grades(teacher_id);
CREATE INDEX IF NOT EXISTS idx_student_academic_history_student_id ON public.student_academic_history(student_id);
CREATE INDEX IF NOT EXISTS idx_student_academic_history_class_id ON public.student_academic_history(class_id);
CREATE INDEX IF NOT EXISTS idx_ai_assignment_attempts_student_id ON public.ai_assignment_attempts(student_id);
