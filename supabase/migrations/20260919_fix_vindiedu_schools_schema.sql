-- Migration: Fix schools schema columns for VindiEdu frontend REST access
-- Ensures the exact fields requested by the frontend exist and are REST queryable.

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'schools'
  ) THEN
    ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS owner_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;
    ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'archived'));
    ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS subscription_plan TEXT DEFAULT 'basic';
    ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS email TEXT;
    ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS phone TEXT;
    ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS address TEXT;
    ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS name TEXT;
    ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();
    ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();
  END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_schools_owner_user_id ON public.schools(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_schools_status ON public.schools(status);
CREATE INDEX IF NOT EXISTS idx_schools_subscription_plan ON public.schools(subscription_plan);
CREATE INDEX IF NOT EXISTS idx_schools_email ON public.schools(email);
CREATE INDEX IF NOT EXISTS idx_schools_phone ON public.schools(phone);
CREATE INDEX IF NOT EXISTS idx_schools_address ON public.schools(address);

-- Optional: ensure public.schools is exposed to REST if using a policy-based Supabase setup
-- You may also need to verify REST role permissions in Supabase dashboard.
