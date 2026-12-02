-- Vindi-Edu school, teacher, class, student, and parent relationship alignment.
--
-- Allocation source of truth:
--   classes.teacher_id = profiles.id for the assigned teacher.
--   classes.school_id = profiles.school_id for the same school.
--
-- Student/parent source of truth:
--   student_profiles.school_id identifies the student's school.
--   student_parents links a parent auth user to that student profile.
--   profiles.school_id keeps parent and student dashboard queries school-scoped.

-- -----------------------------------------------------------------------------
-- 1. Ensure the core relationship columns exist.
-- -----------------------------------------------------------------------------
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS school_id uuid;

ALTER TABLE public.classes
  ADD COLUMN IF NOT EXISTS school_id uuid,
  ADD COLUMN IF NOT EXISTS teacher_id uuid;

ALTER TABLE public.student_profiles
  ADD COLUMN IF NOT EXISTS user_id uuid,
  ADD COLUMN IF NOT EXISTS school_id uuid;

ALTER TABLE public.student_parents
  ADD COLUMN IF NOT EXISTS student_id uuid,
  ADD COLUMN IF NOT EXISTS parent_user_id uuid;

-- -----------------------------------------------------------------------------
-- 2. Make teacher allocation explicit through profiles.id.
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.classes'::regclass
      AND conname = 'classes_teacher_id_profiles_fkey'
  ) THEN
    ALTER TABLE public.classes
      ADD CONSTRAINT classes_teacher_id_profiles_fkey
      FOREIGN KEY (teacher_id) REFERENCES public.profiles(id) ON DELETE SET NULL;
  END IF;
END;
$$;

-- A class can only be assigned to a teacher belonging to the same school.
-- The trigger is used instead of a composite foreign key so existing schemas
-- with different teacher foreign keys remain compatible.
CREATE OR REPLACE FUNCTION public.validate_class_teacher_school()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  teacher_school_id uuid;
BEGIN
  IF NEW.teacher_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT p.school_id
    INTO teacher_school_id
  FROM public.profiles p
  WHERE p.id = NEW.teacher_id
    AND p.role IN ('teacher', 'admin');

  IF teacher_school_id IS NULL OR NEW.school_id IS NULL OR teacher_school_id <> NEW.school_id THEN
    RAISE EXCEPTION 'Class teacher must belong to the same school as the class';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS validate_class_teacher_school ON public.classes;
CREATE TRIGGER validate_class_teacher_school
  BEFORE INSERT OR UPDATE OF school_id, teacher_id ON public.classes
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_class_teacher_school();

-- -----------------------------------------------------------------------------
-- 3. Normalize school teacher links and keep them aligned with profiles.
-- -----------------------------------------------------------------------------
ALTER TABLE public.school_teachers
  ADD COLUMN IF NOT EXISTS school_id uuid,
  ADD COLUMN IF NOT EXISTS teacher_id uuid,
  ADD COLUMN IF NOT EXISTS status text DEFAULT 'active';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.school_teachers'::regclass
      AND conname = 'school_teachers_teacher_id_profiles_fkey'
  ) THEN
    ALTER TABLE public.school_teachers
      ADD CONSTRAINT school_teachers_teacher_id_profiles_fkey
      FOREIGN KEY (teacher_id) REFERENCES public.profiles(id) ON DELETE SET NULL;
  END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_classes_school_teacher
  ON public.classes (school_id, teacher_id);

CREATE INDEX IF NOT EXISTS idx_school_teachers_school_teacher
  ON public.school_teachers (school_id, teacher_id);

CREATE INDEX IF NOT EXISTS idx_profiles_school_role
  ON public.profiles (school_id, role);

-- -----------------------------------------------------------------------------
-- 4. Preserve the parent/student school relationship.
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.student_profiles'::regclass
      AND conname = 'student_profiles_user_id_profiles_fkey'
  ) THEN
    ALTER TABLE public.student_profiles
      ADD CONSTRAINT student_profiles_user_id_profiles_fkey
      FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.student_profiles'::regclass
      AND conname = 'student_profiles_school_id_schools_fkey'
  ) THEN
    ALTER TABLE public.student_profiles
      ADD CONSTRAINT student_profiles_school_id_schools_fkey
      FOREIGN KEY (school_id) REFERENCES public.schools(id) ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.student_parents'::regclass
      AND conname = 'student_parents_student_id_student_profiles_fkey'
  ) THEN
    ALTER TABLE public.student_parents
      ADD CONSTRAINT student_parents_student_id_student_profiles_fkey
      FOREIGN KEY (student_id) REFERENCES public.student_profiles(id) ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.student_parents'::regclass
      AND conname = 'student_parents_parent_user_id_profiles_fkey'
  ) THEN
    ALTER TABLE public.student_parents
      ADD CONSTRAINT student_parents_parent_user_id_profiles_fkey
      FOREIGN KEY (parent_user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
  END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_student_profiles_school_user
  ON public.student_profiles (school_id, user_id);

CREATE INDEX IF NOT EXISTS idx_student_parents_parent_student
  ON public.student_parents (parent_user_id, student_id);

-- Keep the shared profile school_id populated for student and parent dashboards.
UPDATE public.profiles p
SET school_id = sp.school_id
FROM public.student_profiles sp
WHERE sp.user_id = p.id
  AND p.school_id IS NULL
  AND sp.school_id IS NOT NULL;

UPDATE public.profiles parent_profile
SET school_id = student_profile.school_id
FROM public.student_parents parent_link
JOIN public.student_profiles student_profile
  ON student_profile.id = parent_link.student_id
WHERE parent_link.parent_user_id = parent_profile.id
  AND parent_profile.school_id IS NULL
  AND student_profile.school_id IS NOT NULL;

-- -----------------------------------------------------------------------------
-- 5. Useful school-scoped views for dashboard queries.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.school_teacher_classes AS
SELECT
  c.id AS class_id,
  c.school_id,
  c.name AS class_name,
  c.description,
  c.status AS class_status,
  c.teacher_id,
  t.full_name AS teacher_name,
  t.email AS teacher_email
FROM public.classes c
JOIN public.profiles t
  ON t.id = c.teacher_id
 AND t.role IN ('teacher', 'admin')
 AND t.school_id = c.school_id;

CREATE OR REPLACE VIEW public.school_parent_students AS
SELECT
  parent.id AS parent_id,
  parent.school_id,
  parent.email AS parent_email,
  parent.full_name AS parent_name,
  student.id AS student_profile_id,
  student.user_id AS student_id,
  student_profile.full_name AS student_name,
  student_profile.email AS student_email,
  link.relationship,
  link.is_primary_contact
FROM public.student_parents link
JOIN public.student_profiles student
  ON student.id = link.student_id
JOIN public.profiles student_profile
  ON student_profile.id = student.user_id
JOIN public.profiles parent
  ON parent.id = link.parent_user_id
WHERE parent.school_id = student.school_id;

GRANT SELECT ON public.school_teacher_classes TO anon, authenticated;
GRANT SELECT ON public.school_parent_students TO anon, authenticated;
