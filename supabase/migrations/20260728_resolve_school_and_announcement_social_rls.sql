-- Migration: Resolve school, announcement, and social_posts RLS policy failures
-- This migration makes school insert/update policies robust across schema variants
-- and fixes announcement/social post policies for admin-created content.

-- Ensure helper functions exist and are safe across evolving schema.
CREATE OR REPLACE FUNCTION public.is_super_admin(user_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = user_id
      AND p.role = 'super'
  );
$$;

CREATE OR REPLACE FUNCTION public.get_user_school_id(p_user_id uuid)
RETURNS uuid
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
AS $$
DECLARE
  result uuid;
BEGIN
  SELECT school_id INTO result
  FROM public.profiles
  WHERE id = p_user_id
  LIMIT 1;
  IF result IS NOT NULL THEN
    RETURN result;
  END IF;

  SELECT id INTO result
  FROM public.schools
  WHERE admin_id = p_user_id
  LIMIT 1;
  IF result IS NOT NULL THEN
    RETURN result;
  END IF;

  SELECT id INTO result
  FROM public.schools
  WHERE owner_user_id = p_user_id
  LIMIT 1;
  IF result IS NOT NULL THEN
    RETURN result;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name = 'school_admins'
  ) THEN
    SELECT school_id INTO result
    FROM public.school_admins
    WHERE user_id = p_user_id
    LIMIT 1;
    IF result IS NOT NULL THEN
      RETURN result;
    END IF;
  END IF;

  RETURN NULL;
END;
$$;

-- ------------------------------------------------------------
-- Ensure affected tables have the expected columns/indexes
-- ------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'schools'
  ) THEN
    ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS admin_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
    ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS owner_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;
    CREATE INDEX IF NOT EXISTS idx_schools_admin_id ON public.schools(admin_id);
    CREATE INDEX IF NOT EXISTS idx_schools_owner_user_id ON public.schools(owner_user_id);
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'announcements_extended'
  ) THEN
    ALTER TABLE public.announcements_extended ADD COLUMN IF NOT EXISTS school_id UUID REFERENCES public.schools(id) ON DELETE CASCADE;
    ALTER TABLE public.announcements_extended ADD COLUMN IF NOT EXISTS posted_by UUID REFERENCES public.profiles(id) ON DELETE CASCADE;
    ALTER TABLE public.announcements_extended ADD COLUMN IF NOT EXISTS description TEXT;
    ALTER TABLE public.announcements_extended ADD COLUMN IF NOT EXISTS image_url TEXT;
    ALTER TABLE public.announcements_extended ADD COLUMN IF NOT EXISTS target_roles TEXT[] DEFAULT ARRAY['student','teacher','parent'];
    ALTER TABLE public.announcements_extended ADD COLUMN IF NOT EXISTS is_urgent BOOLEAN DEFAULT FALSE;
    CREATE INDEX IF NOT EXISTS idx_announcements_extended_school ON public.announcements_extended(school_id);
    CREATE INDEX IF NOT EXISTS idx_announcements_extended_posted_by ON public.announcements_extended(posted_by);
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'social_posts'
  ) THEN
    ALTER TABLE public.social_posts ADD COLUMN IF NOT EXISTS school_id UUID REFERENCES public.schools(id) ON DELETE CASCADE;
    ALTER TABLE public.social_posts ADD COLUMN IF NOT EXISTS author_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;
    ALTER TABLE public.social_posts ADD COLUMN IF NOT EXISTS content TEXT;
    ALTER TABLE public.social_posts ADD COLUMN IF NOT EXISTS media_url TEXT;
    ALTER TABLE public.social_posts ADD COLUMN IF NOT EXISTS visibility TEXT DEFAULT 'public';
    CREATE INDEX IF NOT EXISTS idx_social_posts_school_id ON public.social_posts(school_id);
    CREATE INDEX IF NOT EXISTS idx_social_posts_author_id ON public.social_posts(author_id);
  END IF;
END;
$$;

-- ------------------------------------------------------------
-- School RLS policies
-- ------------------------------------------------------------
DO $$
DECLARE
  has_admin_id BOOLEAN;
  has_owner_user_id BOOLEAN;
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'schools'
  ) THEN
    ALTER TABLE public.schools ENABLE ROW LEVEL SECURITY;

    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'schools' AND column_name = 'admin_id'
    ) INTO has_admin_id;

    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'schools' AND column_name = 'owner_user_id'
    ) INTO has_owner_user_id;

    DROP POLICY IF EXISTS schools_select_all ON public.schools;
    DROP POLICY IF EXISTS schools_insert_own ON public.schools;
    DROP POLICY IF EXISTS schools_insert_admin ON public.schools;
    DROP POLICY IF EXISTS schools_update_own ON public.schools;
    DROP POLICY IF EXISTS schools_update_admin ON public.schools;
    DROP POLICY IF EXISTS "Users can create their school" ON public.schools;
    DROP POLICY IF EXISTS "Users can view their school" ON public.schools;

    CREATE POLICY schools_select_all ON public.schools
      FOR SELECT
      USING (true);

    IF has_admin_id AND has_owner_user_id THEN
      CREATE POLICY schools_insert_own ON public.schools
        FOR INSERT
        WITH CHECK (
          public.is_super_admin(auth.uid())
          OR admin_id = auth.uid()
          OR owner_user_id = auth.uid()
        );

      CREATE POLICY schools_update_own ON public.schools
        FOR UPDATE
        USING (
          public.is_super_admin(auth.uid())
          OR admin_id = auth.uid()
          OR owner_user_id = auth.uid()
        );
    ELSIF has_admin_id THEN
      CREATE POLICY schools_insert_own ON public.schools
        FOR INSERT
        WITH CHECK (
          public.is_super_admin(auth.uid())
          OR admin_id = auth.uid()
        );

      CREATE POLICY schools_update_own ON public.schools
        FOR UPDATE
        USING (
          public.is_super_admin(auth.uid())
          OR admin_id = auth.uid()
        );
    ELSIF has_owner_user_id THEN
      CREATE POLICY schools_insert_own ON public.schools
        FOR INSERT
        WITH CHECK (
          public.is_super_admin(auth.uid())
          OR owner_user_id = auth.uid()
        );

      CREATE POLICY schools_update_own ON public.schools
        FOR UPDATE
        USING (
          public.is_super_admin(auth.uid())
          OR owner_user_id = auth.uid()
        );
    ELSE
      CREATE POLICY schools_insert_own ON public.schools
        FOR INSERT
        WITH CHECK (
          public.is_super_admin(auth.uid())
        );

      CREATE POLICY schools_update_own ON public.schools
        FOR UPDATE
        USING (
          public.is_super_admin(auth.uid())
        );
    END IF;
  END IF;
END;
$$;

-- ------------------------------------------------------------
-- Announcements RLS policies
-- ------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'announcements_extended'
  ) THEN
    ALTER TABLE public.announcements_extended ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS announcements_extended_select_by_school_members ON public.announcements_extended;
    DROP POLICY IF EXISTS announcements_extended_insert_by_admin ON public.announcements_extended;
    DROP POLICY IF EXISTS announcements_extended_update_by_poster ON public.announcements_extended;
    DROP POLICY IF EXISTS announcements_extended_delete_by_poster ON public.announcements_extended;
    DROP POLICY IF EXISTS announcements_extended_select_all ON public.announcements_extended;
    DROP POLICY IF EXISTS announcements_extended_insert_all ON public.announcements_extended;

    CREATE POLICY announcements_extended_select_by_school_members ON public.announcements_extended
      FOR SELECT
      USING (
        public.is_super_admin(auth.uid())
        OR (school_id IS NOT NULL AND school_id = public.get_user_school_id(auth.uid()))
      );

    CREATE POLICY announcements_extended_insert_by_admin ON public.announcements_extended
      FOR INSERT
      WITH CHECK (
        (posted_by = auth.uid() OR public.is_super_admin(auth.uid()))
        AND school_id IS NOT NULL
        AND school_id = public.get_user_school_id(auth.uid())
        AND (
          (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin'
          OR public.is_super_admin(auth.uid())
        )
      );

    CREATE POLICY announcements_extended_update_by_poster ON public.announcements_extended
      FOR UPDATE
      USING (
        posted_by = auth.uid()
        OR public.is_super_admin(auth.uid())
      );

    CREATE POLICY announcements_extended_delete_by_poster ON public.announcements_extended
      FOR DELETE
      USING (
        posted_by = auth.uid()
        OR public.is_super_admin(auth.uid())
      );
  END IF;
END;
$$;

-- ------------------------------------------------------------
-- Social posts RLS policies
-- ------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'social_posts'
  ) THEN
    ALTER TABLE public.social_posts ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS social_posts_insert_authenticated ON public.social_posts;
    DROP POLICY IF EXISTS social_posts_select_public_or_school ON public.social_posts;
    DROP POLICY IF EXISTS social_posts_select_school ON public.social_posts;
    DROP POLICY IF EXISTS social_posts_select_all ON public.social_posts;

    CREATE POLICY social_posts_insert_authenticated ON public.social_posts
      FOR INSERT
      WITH CHECK (
        author_id = auth.uid()
        AND school_id IS NOT NULL
      );

    CREATE POLICY social_posts_select_public_or_school ON public.social_posts
      FOR SELECT
      USING (
        visibility = 'public'
        OR public.is_super_admin(auth.uid())
        OR (school_id IS NOT NULL AND school_id = public.get_user_school_id(auth.uid()))
      );
  END IF;
END;
$$;
