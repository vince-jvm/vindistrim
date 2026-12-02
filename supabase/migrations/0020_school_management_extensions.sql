-- Create school management tables and link classes to schools

CREATE TABLE IF NOT EXISTS public.schools (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  name text NOT NULL,
  location text,
  rep_name text,
  rep_contact text,
  website text,
  logo_url text,
  description text,
  status text DEFAULT 'pending',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.school_join_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  email text NOT NULL,
  message text,
  status text DEFAULT 'pending',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.school_teachers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  name text NOT NULL,
  email text NOT NULL,
  phone text,
  specialization text,
  status text DEFAULT 'pending',
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE IF EXISTS public.classes
  ADD COLUMN IF NOT EXISTS school_id uuid REFERENCES public.schools(id) ON DELETE SET NULL;

ALTER TABLE IF EXISTS public.classes
  ADD COLUMN IF NOT EXISTS school_teacher_id uuid REFERENCES public.school_teachers(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_classes_school_id ON public.classes(school_id);
CREATE INDEX IF NOT EXISTS idx_classes_school_teacher_id ON public.classes(school_teacher_id);
CREATE INDEX IF NOT EXISTS idx_school_join_requests_school_id ON public.school_join_requests(school_id);
CREATE INDEX IF NOT EXISTS idx_school_teachers_school_id ON public.school_teachers(school_id);
CREATE INDEX IF NOT EXISTS idx_school_teachers_email ON public.school_teachers(email);
