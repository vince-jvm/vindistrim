CREATE OR REPLACE FUNCTION public.ensure_vindi_edu_profile(
  p_full_name text DEFAULT NULL,
  p_avatar_url text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_email text := nullif(auth.jwt() ->> 'email', '');
  v_full_name text := nullif(trim(coalesce(p_full_name, '')), '');
  v_profile public.profiles;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'You must be signed in to create your education profile';
  END IF;

  IF v_email IS NULL THEN
    SELECT email INTO v_email FROM auth.users WHERE id = v_user_id;
  END IF;

  IF v_email IS NULL THEN
    RAISE EXCEPTION 'Your account needs an email address to create an education profile';
  END IF;

  IF v_full_name IS NULL THEN
    v_full_name := split_part(coalesce(v_email, 'Student'), '@', 1);
  END IF;

  INSERT INTO public.profiles (id, email, full_name, role, avatar_url)
  VALUES (v_user_id, v_email, v_full_name, 'student', nullif(trim(p_avatar_url), ''))
  ON CONFLICT (id) DO UPDATE SET
    email = coalesce(EXCLUDED.email, profiles.email),
    full_name = coalesce(nullif(trim(profiles.full_name), ''), EXCLUDED.full_name),
    avatar_url = coalesce(nullif(trim(profiles.avatar_url), ''), EXCLUDED.avatar_url),
    role = CASE
      WHEN profiles.role IN ('super', 'super_admin', 'admin', 'teacher', 'student', 'parent') THEN profiles.role
      ELSE 'student'
    END,
    updated_at = now()
  RETURNING * INTO v_profile;

  RETURN to_jsonb(v_profile);
END;
$$;

ALTER FUNCTION public.ensure_vindi_edu_profile(text, text) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.ensure_vindi_edu_profile(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ensure_vindi_edu_profile(text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.upgrade_vindi_edu_role(
  p_role text,
  p_school_name text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_school_name text := nullif(trim(coalesce(p_school_name, '')), '');
  v_school_id uuid;
  v_profile public.profiles;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'You must be signed in to upgrade your education role';
  END IF;

  IF p_role IS NULL OR p_role NOT IN ('admin', 'parent') THEN
    RAISE EXCEPTION 'Choose school administrator or parent';
  END IF;

  SELECT * INTO v_profile
  FROM public.profiles
  WHERE id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Your student profile is not ready yet. Refresh and try again';
  END IF;

  IF v_profile.role IS DISTINCT FROM 'student' THEN
    RAISE EXCEPTION 'Only student accounts can be upgraded';
  END IF;

  IF p_role = 'admin' THEN
    IF v_school_name IS NULL THEN
      RAISE EXCEPTION 'Enter a school name to create a school administrator account';
    END IF;

    INSERT INTO public.schools (name, admin_id, owner_user_id)
    VALUES (v_school_name, v_user_id, v_user_id)
    ON CONFLICT (name) DO NOTHING
    RETURNING id INTO v_school_id;

    IF v_school_id IS NULL THEN
      RAISE EXCEPTION 'A school with that name already exists. Contact its administrator to get access';
    END IF;
  END IF;

  UPDATE public.profiles
  SET role = p_role,
      school_id = CASE WHEN p_role = 'admin' THEN v_school_id ELSE school_id END,
      school_name = CASE WHEN p_role = 'admin' THEN v_school_name ELSE school_name END,
      updated_at = now()
  WHERE id = v_user_id
  RETURNING * INTO v_profile;

  RETURN to_jsonb(v_profile);
END;
$$;

ALTER FUNCTION public.upgrade_vindi_edu_role(text, text) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.upgrade_vindi_edu_role(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.upgrade_vindi_edu_role(text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.request_vindi_edu_teacher_role(
  p_school_id uuid,
  p_subjects text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_profile public.profiles;
  v_email text;
  v_request public.teacher_join_requests;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'You must be signed in to request teacher access';
  END IF;

  SELECT * INTO v_profile
  FROM public.profiles
  WHERE id = v_user_id
  FOR UPDATE;

  IF NOT FOUND OR v_profile.role IS DISTINCT FROM 'student' THEN
    RAISE EXCEPTION 'Only student accounts can request teacher access';
  END IF;

  SELECT lower(trim(email)) INTO v_email
  FROM auth.users
  WHERE id = v_user_id;

  IF v_email IS NULL THEN
    RAISE EXCEPTION 'Your account needs an email address to request teacher access';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.schools
    WHERE id = p_school_id AND coalesce(status, 'active') = 'active'
  ) THEN
    RAISE EXCEPTION 'Choose an active school';
  END IF;

  INSERT INTO public.teacher_join_requests (
    school_id, teacher_email, teacher_name, subjects, status
  )
  VALUES (
    p_school_id,
    v_email,
    coalesce(nullif(trim(v_profile.full_name), ''), v_email),
    nullif(trim(coalesce(p_subjects, '')), ''),
    'pending'
  )
  ON CONFLICT (school_id, teacher_email) DO UPDATE SET
    teacher_name = EXCLUDED.teacher_name,
    subjects = EXCLUDED.subjects,
    status = 'pending',
    approved_by = NULL,
    approved_at = NULL,
    rejected_reason = NULL,
    updated_at = now()
  RETURNING * INTO v_request;

  RETURN to_jsonb(v_request);
END;
$$;

ALTER FUNCTION public.request_vindi_edu_teacher_role(uuid, text) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.request_vindi_edu_teacher_role(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.request_vindi_edu_teacher_role(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.create_vindi_edu_profile_for_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
DECLARE
  v_role text := lower(trim(coalesce(NEW.raw_user_meta_data ->> 'role', '')));
  v_school_name text := nullif(trim(coalesce(NEW.raw_user_meta_data ->> 'school_name', '')), '');
  v_full_name text := coalesce(
    nullif(trim(NEW.raw_user_meta_data ->> 'full_name'), ''),
    nullif(trim(NEW.raw_user_meta_data ->> 'name'), ''),
    split_part(coalesce(NEW.email, 'Student'), '@', 1)
  );
BEGIN
  IF NEW.email IS NULL THEN
    RETURN NEW;
  END IF;

  IF v_role NOT IN ('admin', 'teacher', 'student', 'parent') THEN
    v_role := 'student';
  END IF;

  IF v_role = 'admin' AND v_school_name IS NULL THEN
    v_role := 'student';
  END IF;

  INSERT INTO public.profiles (id, email, full_name, role, school_name, avatar_url)
  VALUES (
    NEW.id,
    NEW.email,
    v_full_name,
    v_role,
    CASE WHEN v_role = 'admin' THEN v_school_name ELSE NULL END,
    nullif(trim(coalesce(NEW.raw_user_meta_data ->> 'avatar_url', '')), '')
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

ALTER FUNCTION public.create_vindi_edu_profile_for_new_user() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.create_vindi_edu_profile_for_new_user() FROM PUBLIC;

DROP TRIGGER IF EXISTS on_auth_user_vindi_edu_profile_created ON auth.users;
CREATE TRIGGER on_auth_user_vindi_edu_profile_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.create_vindi_edu_profile_for_new_user();
