ALTER TABLE IF EXISTS public.classes
  ADD COLUMN IF NOT EXISTS school_teacher_id uuid
  REFERENCES public.school_teachers(id) ON DELETE SET NULL;

NOTIFY pgrst, 'reload schema';
