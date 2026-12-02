ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS subjects text[];

ALTER TABLE public.school_teachers
  ADD COLUMN IF NOT EXISTS teacher_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS status text DEFAULT 'active';

ALTER TABLE public.classes
  ADD COLUMN IF NOT EXISTS school_teacher_id uuid REFERENCES public.school_teachers(id) ON DELETE SET NULL;

ALTER TABLE public.student_profiles
  ADD COLUMN IF NOT EXISTS parent_email text,
  ADD COLUMN IF NOT EXISTS roll_number text,
  ADD COLUMN IF NOT EXISTS school_id uuid REFERENCES public.schools(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE;

CREATE UNIQUE INDEX IF NOT EXISTS idx_student_profiles_user_id_unique
  ON public.student_profiles(user_id);

CREATE TABLE IF NOT EXISTS public.class_enrollments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  enrolled_by uuid REFERENCES auth.users(id) ON DELETE RESTRICT,
  enrollment_date timestamptz DEFAULT now(),
  status text DEFAULT 'active',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  CONSTRAINT unique_enrollment UNIQUE (class_id, student_id)
);

ALTER TABLE public.class_enrollments
  ADD COLUMN IF NOT EXISTS enrolled_by uuid REFERENCES auth.users(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS enrollment_date timestamptz DEFAULT now(),
  ADD COLUMN IF NOT EXISTS status text DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();

CREATE OR REPLACE FUNCTION public.is_school_admin_for_school(p_school_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
  SELECT p_school_id IS NOT NULL AND (
    EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND (
          p.role IN ('super', 'super_admin')
          OR (p.role = 'admin' AND p.school_id = p_school_id)
        )
    )
    OR EXISTS (
      SELECT 1
      FROM public.schools s
      WHERE s.id = p_school_id
        AND (s.admin_id = auth.uid() OR s.owner_user_id = auth.uid())
    )
    OR EXISTS (
      SELECT 1
      FROM public.school_admins sa
      WHERE sa.school_id = p_school_id
        AND sa.user_id = auth.uid()
        AND coalesce(sa.is_active, true)
    )
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_school_admin_for_school(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.lookup_school_teacher_by_email(p_school_id uuid, p_email text)
RETURNS uuid
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
DECLARE
  v_teacher_id uuid;
BEGIN
  IF NOT public.is_school_admin_for_school(p_school_id) THEN
    RAISE EXCEPTION 'You do not have permission to manage teachers for this school';
  END IF;

  SELECT u.id INTO v_teacher_id
  FROM auth.users u
  LEFT JOIN public.profiles p ON p.id = u.id
  WHERE lower(u.email) = lower(trim(p_email))
    AND (
      p.id IS NULL
      OR (
        (p.school_id IS NULL OR p.school_id = p_school_id)
        AND (p.role IS NULL OR p.role IN ('student', 'teacher'))
      )
    )
  LIMIT 1;

  RETURN v_teacher_id;
END;
$$;

REVOKE ALL ON FUNCTION public.lookup_school_teacher_by_email(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.lookup_school_teacher_by_email(uuid, text) TO authenticated;

DROP POLICY IF EXISTS classes_select_admin ON public.classes;
CREATE POLICY classes_select_admin ON public.classes
  FOR SELECT TO authenticated
  USING (public.is_school_admin_for_school(school_id));

DROP POLICY IF EXISTS classes_insert_admin ON public.classes;
CREATE POLICY classes_insert_admin ON public.classes
  FOR INSERT TO authenticated
  WITH CHECK (public.is_school_admin_for_school(school_id));

DROP POLICY IF EXISTS classes_update_admin ON public.classes;
CREATE POLICY classes_update_admin ON public.classes
  FOR UPDATE TO authenticated
  USING (public.is_school_admin_for_school(school_id))
  WITH CHECK (public.is_school_admin_for_school(school_id));

CREATE OR REPLACE FUNCTION public.admin_upsert_school_teacher(
  p_school_id uuid,
  p_teacher_id uuid,
  p_full_name text,
  p_email text,
  p_phone text,
  p_subjects text[],
  p_class_ids uuid[],
  p_replace_assignments boolean
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
DECLARE
  v_profile_school_id uuid;
  v_profile_role text;
  v_school_teacher_id uuid;
BEGIN
  IF NOT public.is_school_admin_for_school(p_school_id) THEN
    RAISE EXCEPTION 'You do not have permission to manage teachers for this school';
  END IF;

  IF p_teacher_id IS NULL OR p_teacher_id = auth.uid() THEN
    RAISE EXCEPTION 'Select a teacher account other than the school admin account';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = p_teacher_id) THEN
    RAISE EXCEPTION 'The teacher account does not exist';
  END IF;

  SELECT school_id, role
    INTO v_profile_school_id, v_profile_role
  FROM public.profiles
  WHERE id = p_teacher_id
  FOR UPDATE;

  IF FOUND AND v_profile_school_id IS NOT NULL AND v_profile_school_id <> p_school_id THEN
    RAISE EXCEPTION 'Teacher account is already linked to a different school';
  END IF;

  IF FOUND AND v_profile_role IN ('admin', 'super', 'super_admin') THEN
    RAISE EXCEPTION 'An administrator account cannot be added as a teacher';
  END IF;

  INSERT INTO public.profiles (id, email, full_name, phone, role, school_id, subjects)
  VALUES (p_teacher_id, lower(trim(p_email)), trim(p_full_name), nullif(trim(p_phone), ''), 'teacher', p_school_id, p_subjects)
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = EXCLUDED.full_name,
    phone = EXCLUDED.phone,
    role = 'teacher',
    school_id = p_school_id,
    subjects = EXCLUDED.subjects,
    updated_at = now();

  SELECT id
    INTO v_school_teacher_id
  FROM public.school_teachers
  WHERE school_id = p_school_id
    AND lower(email) = lower(trim(p_email))
  ORDER BY created_at DESC
  LIMIT 1
  FOR UPDATE;

  IF v_school_teacher_id IS NULL THEN
    INSERT INTO public.school_teachers (school_id, teacher_id, name, email, phone, status, created_by)
    VALUES (p_school_id, p_teacher_id, trim(p_full_name), lower(trim(p_email)), nullif(trim(p_phone), ''), 'active', auth.uid())
    RETURNING id INTO v_school_teacher_id;
  ELSE
    UPDATE public.school_teachers
    SET teacher_id = p_teacher_id,
        name = trim(p_full_name),
        email = lower(trim(p_email)),
        phone = nullif(trim(p_phone), ''),
        status = 'active',
        created_by = auth.uid(),
        updated_at = now()
    WHERE id = v_school_teacher_id;
  END IF;

  IF p_replace_assignments THEN
    IF EXISTS (
      SELECT 1
      FROM unnest(coalesce(p_class_ids, '{}'::uuid[])) AS selected_class(id)
      WHERE NOT EXISTS (
        SELECT 1 FROM public.classes c
        WHERE c.id = selected_class.id AND c.school_id = p_school_id
      )
    ) THEN
      RAISE EXCEPTION 'Every assigned class must belong to this school';
    END IF;

    UPDATE public.classes
    SET teacher_id = NULL, school_teacher_id = NULL
    WHERE school_id = p_school_id
      AND teacher_id = p_teacher_id
      AND id <> ALL(coalesce(p_class_ids, '{}'::uuid[]));

    UPDATE public.classes
    SET teacher_id = p_teacher_id, school_teacher_id = v_school_teacher_id
    WHERE school_id = p_school_id
      AND id = ANY(coalesce(p_class_ids, '{}'::uuid[]));
  END IF;

  RETURN v_school_teacher_id;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_upsert_school_teacher(uuid, uuid, text, text, text, text[], uuid[], boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_upsert_school_teacher(uuid, uuid, text, text, text, text[], uuid[], boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_remove_school_teacher(p_school_id uuid, p_teacher_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
BEGIN
  IF NOT public.is_school_admin_for_school(p_school_id) THEN
    RAISE EXCEPTION 'You do not have permission to manage teachers for this school';
  END IF;

  UPDATE public.classes
  SET teacher_id = NULL, school_teacher_id = NULL
  WHERE school_id = p_school_id AND teacher_id = p_teacher_id;

  DELETE FROM public.school_teachers
  WHERE school_id = p_school_id AND teacher_id = p_teacher_id;

  UPDATE public.profiles
  SET role = 'student', school_id = NULL, subjects = NULL, updated_at = now()
  WHERE id = p_teacher_id AND school_id = p_school_id AND role = 'teacher';
END;
$$;

REVOKE ALL ON FUNCTION public.admin_remove_school_teacher(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_remove_school_teacher(uuid, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.lookup_class_user_by_email(
  p_class_id uuid,
  p_email text,
  p_expected_role text
)
RETURNS uuid
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
DECLARE
  v_school_id uuid;
  v_user_id uuid;
BEGIN
  IF p_expected_role NOT IN ('student', 'parent') THEN
    RAISE EXCEPTION 'Unsupported account type';
  END IF;

  SELECT c.school_id INTO v_school_id
  FROM public.classes c
  WHERE c.id = p_class_id AND c.teacher_id = auth.uid();

  IF v_school_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.role = 'teacher' AND p.school_id = v_school_id
  ) THEN
    RAISE EXCEPTION 'You can only manage students in classes assigned to you';
  END IF;

  SELECT p.id INTO v_user_id
  FROM public.profiles p
  WHERE lower(p.email) = lower(trim(p_email))
    AND p.role = p_expected_role
    AND (p.school_id IS NULL OR p.school_id = v_school_id)
  LIMIT 1;

  IF v_user_id IS NOT NULL THEN
    RETURN v_user_id;
  END IF;

  SELECT u.id INTO v_user_id
  FROM auth.users u
  WHERE lower(u.email) = lower(trim(p_email))
    AND NOT EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = u.id
        AND (p.role IS DISTINCT FROM p_expected_role OR (p.school_id IS NOT NULL AND p.school_id <> v_school_id))
    )
  LIMIT 1;

  RETURN v_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.lookup_class_user_by_email(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.lookup_class_user_by_email(uuid, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.teacher_enroll_student(
  p_class_id uuid,
  p_student_id uuid,
  p_student_name text,
  p_student_email text,
  p_parent_email text,
  p_roll_number text,
  p_parent_user_id uuid DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
DECLARE
  v_school_id uuid;
  v_student_profile_id uuid;
BEGIN
  SELECT c.school_id INTO v_school_id
  FROM public.classes c
  WHERE c.id = p_class_id AND c.teacher_id = auth.uid();

  IF v_school_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.role = 'teacher' AND p.school_id = v_school_id
  ) THEN
    RAISE EXCEPTION 'You can only enroll students in classes assigned to you';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = p_student_id) THEN
    RAISE EXCEPTION 'The student account does not exist';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = p_student_id
      AND (p.role IS NOT NULL AND p.role <> 'student'
        OR (p.school_id IS NOT NULL AND p.school_id <> v_school_id))
  ) THEN
    RAISE EXCEPTION 'This account is already assigned to a different role or school';
  END IF;

  INSERT INTO public.profiles (id, email, full_name, role, school_id)
  VALUES (p_student_id, lower(trim(p_student_email)), trim(p_student_name), 'student', v_school_id)
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = EXCLUDED.full_name,
    role = 'student',
    school_id = v_school_id,
    updated_at = now();

  INSERT INTO public.student_profiles (user_id, school_id, parent_email, roll_number)
  VALUES (p_student_id, v_school_id, nullif(lower(trim(p_parent_email)), ''), nullif(trim(p_roll_number), ''))
  ON CONFLICT (user_id) DO UPDATE SET
    school_id = EXCLUDED.school_id,
    parent_email = EXCLUDED.parent_email,
    roll_number = EXCLUDED.roll_number,
    updated_at = now()
  RETURNING id INTO v_student_profile_id;

  IF p_parent_user_id IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = p_parent_user_id) THEN
      RAISE EXCEPTION 'The parent account does not exist';
    END IF;

    IF EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = p_parent_user_id
        AND (p.role IS NOT NULL AND p.role <> 'parent'
          OR (p.school_id IS NOT NULL AND p.school_id <> v_school_id))
    ) THEN
      RAISE EXCEPTION 'This parent account is already assigned to a different role or school';
    END IF;

    INSERT INTO public.profiles (id, email, full_name, role, school_id)
    SELECT p_parent_user_id, u.email, 'Parent', 'parent', v_school_id
    FROM auth.users u
    WHERE u.id = p_parent_user_id
    ON CONFLICT (id) DO UPDATE SET role = 'parent', school_id = v_school_id, updated_at = now();

    INSERT INTO public.student_parents (
      student_id, parent_user_id, relationship, is_primary_contact,
      can_view_attendance, can_view_results, can_view_announcements, can_message_teacher
    )
    VALUES (v_student_profile_id, p_parent_user_id, 'guardian', true, true, true, true, true)
    ON CONFLICT (student_id, parent_user_id) DO UPDATE SET
      is_primary_contact = true,
      can_view_attendance = true,
      can_view_results = true,
      can_view_announcements = true,
      can_message_teacher = true;
  END IF;

  INSERT INTO public.class_enrollments (class_id, student_id, enrolled_by, enrollment_date, status)
  VALUES (p_class_id, p_student_id, auth.uid(), now(), 'active')
  ON CONFLICT (class_id, student_id) DO UPDATE SET
    enrolled_by = EXCLUDED.enrolled_by,
    enrollment_date = EXCLUDED.enrollment_date,
    status = 'active',
    updated_at = now();
END;
$$;

REVOKE ALL ON FUNCTION public.teacher_enroll_student(uuid, uuid, text, text, text, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.teacher_enroll_student(uuid, uuid, text, text, text, text, uuid) TO authenticated;