ALTER TABLE IF EXISTS public.school_teachers
  ADD COLUMN IF NOT EXISTS teacher_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_school_teachers_teacher_id
  ON public.school_teachers (teacher_id);
