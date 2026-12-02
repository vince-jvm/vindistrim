-- Migration: Allow teachers to insert classes and make social posts public-selectable
-- 1) Add RLS policy to let teachers create classes belonging to their profile
-- 2) Update social_posts SELECT policy to allow public posts to be visible to everyone

-- 1. Allow teachers to insert classes where they are the teacher and school matches their profile
ALTER TABLE IF EXISTS public.classes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "classes_insert_teacher" ON public.classes;
CREATE POLICY "classes_insert_teacher" ON public.classes FOR INSERT
  WITH CHECK (
    teacher_id = auth.uid() AND
    school_id = (
      SELECT school_id FROM public.profiles WHERE id = auth.uid()
    )
  );

-- 2. Permit selecting social posts that are public or belong to the user's school
ALTER TABLE IF EXISTS public.social_posts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "social_posts_select_school" ON public.social_posts;
CREATE POLICY "social_posts_select_public_or_school" ON public.social_posts FOR SELECT
  USING (
    visibility = 'public' OR
    school_id IN (
      SELECT school_id FROM public.profiles WHERE id = auth.uid()
    )
  );

-- Notes: Run this migration against your Supabase DB and clear schema cache if needed.
