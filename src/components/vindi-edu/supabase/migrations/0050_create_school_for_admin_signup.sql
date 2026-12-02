ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS school_id uuid,
  ADD COLUMN IF NOT EXISTS school_name text,
  ADD COLUMN IF NOT EXISTS full_name text,
  ADD COLUMN IF NOT EXISTS role text;

ALTER TABLE public.schools
  ADD COLUMN IF NOT EXISTS admin_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS owner_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE OR REPLACE FUNCTION public.create_school_for_admin_signup()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
DECLARE
  v_role text;
  v_school_name text;
  v_school_id uuid;
BEGIN
  v_role := lower(trim(coalesce(NEW.raw_user_meta_data ->> 'role', '')));
  v_school_name := nullif(trim(coalesce(NEW.raw_user_meta_data ->> 'school_name', '')), '');

  IF v_role <> 'admin' OR v_school_name IS NULL THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.profiles (id, email, full_name, role, school_name)
  VALUES (
    NEW.id,
    NEW.email,
    coalesce(nullif(trim(NEW.raw_user_meta_data ->> 'full_name'), ''), split_part(NEW.email, '@', 1)),
    'admin',
    v_school_name
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = EXCLUDED.full_name,
    role = 'admin',
    school_name = EXCLUDED.school_name,
    updated_at = now();

  INSERT INTO public.schools (name, admin_id, owner_user_id)
  VALUES (v_school_name, NEW.id, NEW.id)
  ON CONFLICT (name) DO NOTHING
  RETURNING id INTO v_school_id;

  IF v_school_id IS NULL THEN
    RAISE EXCEPTION 'A school with this name already exists. Please use its existing school admin account or choose a unique name.';
  END IF;

  UPDATE public.profiles
  SET school_id = v_school_id,
      school_name = v_school_name,
      updated_at = now()
  WHERE id = NEW.id;

  RETURN NEW;
END;
$$;

ALTER FUNCTION public.create_school_for_admin_signup() OWNER TO postgres;

DROP TRIGGER IF EXISTS on_auth_user_school_profile_created ON auth.users;
CREATE TRIGGER on_auth_user_school_profile_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.create_school_for_admin_signup();