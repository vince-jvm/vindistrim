-- Add room_code to classes table and create class_subjects table
ALTER TABLE public.classes ADD COLUMN IF NOT EXISTS room_code text;

CREATE TABLE IF NOT EXISTS public.class_subjects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  name text NOT NULL,
  teacher_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.students (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  email text NOT NULL,
  grade_level text,
  enrollment_date timestamptz DEFAULT now(),
  status text DEFAULT 'active',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.class_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  role text DEFAULT 'student',
  joined_at timestamptz DEFAULT now(),
  UNIQUE(class_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.subject_materials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id uuid NOT NULL REFERENCES public.class_subjects(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  file_path text NOT NULL,
  file_type text NOT NULL, -- 'pdf', 'image', 'doc', etc.
  uploaded_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_class_subjects_class_id ON public.class_subjects(class_id);
CREATE INDEX IF NOT EXISTS idx_students_user_id ON public.students(user_id);
CREATE INDEX IF NOT EXISTS idx_class_members_class_id ON public.class_members(class_id);
CREATE INDEX IF NOT EXISTS idx_class_members_user_id ON public.class_members(user_id);
CREATE INDEX IF NOT EXISTS idx_subject_materials_subject_id ON public.subject_materials(subject_id);

-- Update existing class_enrollments to class_members for consistency
DO $$
DECLARE
  enrollment_user_column text;
  enrollment_date_column text;
BEGIN
  SELECT column_name
  INTO enrollment_user_column
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name = 'class_enrollments'
    AND column_name IN ('user_id', 'student_id')
  ORDER BY CASE column_name WHEN 'user_id' THEN 1 ELSE 2 END
  LIMIT 1;

  SELECT column_name
  INTO enrollment_date_column
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name = 'class_enrollments'
    AND column_name IN ('enrolled_at', 'enrollment_date', 'created_at')
  ORDER BY CASE column_name
    WHEN 'enrolled_at' THEN 1
    WHEN 'enrollment_date' THEN 2
    ELSE 3
  END
  LIMIT 1;

  IF enrollment_user_column IS NULL THEN
    RAISE EXCEPTION 'class_enrollments has no user_id or student_id column';
  END IF;

  EXECUTE format(
    'INSERT INTO public.class_members (class_id, user_id, joined_at)
     SELECT class_id, %I, %s FROM public.class_enrollments
     ON CONFLICT (class_id, user_id) DO NOTHING',
    enrollment_user_column,
    CASE
      WHEN enrollment_date_column IS NULL THEN 'now()'
      ELSE format('%I', enrollment_date_column)
    END
  );
END $$;

-- Migrate existing students to students table
INSERT INTO public.students (user_id, name, email, status)
SELECT u.id, u.name, u.email, 'active'
FROM public.users u
WHERE u.role = 'student'
  AND NOT EXISTS (
    SELECT 1
    FROM public.students s
    WHERE s.user_id = u.id
  );