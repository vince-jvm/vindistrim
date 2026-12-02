-- Migration: Add admin_id to schools to satisfy RLS checks
-- Run this in Supabase SQL Editor or as part of your migration batch

-- 1) Add admin_id column if missing (safe to rerun)
ALTER TABLE public.schools
  ADD COLUMN IF NOT EXISTS admin_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

-- 2) Add index for admin lookup
CREATE INDEX IF NOT EXISTS idx_schools_admin_id ON public.schools(admin_id);

-- 3) Optional: if you have a known mapping of school owners, you can set admin_id here.
-- Uncomment and modify the below only if you are confident about mappings.
-- UPDATE public.schools s
-- SET admin_id = p.id
-- FROM public.profiles p
-- WHERE p.role = 'admin' AND p.email = s.contact_email -- adjust join condition as appropriate
--   AND s.admin_id IS NULL;

-- 4) Notes:
-- If an existing RLS policy requires admin_id in the INSERT check, ensure the client includes admin_id when creating a school OR adjust that RLS policy safely to accept cases where admin_id may be set later.
-- After running, clear Supabase schema cache: Settings → Database → Schema Cache → Clear Cache (if available).
