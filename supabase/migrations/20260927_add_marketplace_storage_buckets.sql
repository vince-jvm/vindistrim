-- Add marketplace storage buckets and secure storage policies
-- Creates `products`, `ad-image`, and `channel-video` buckets with public read and authenticated write/update/delete policies.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Ensure buckets exist and are publicly readable
INSERT INTO storage.buckets (id, name, public)
VALUES
  ('products', 'products', true),
  ('assets', 'assets', true),
  ('ad-image', 'ad-image', true),
  ('channel-video', 'channel-video', true),
  ('vindi-social', 'vindi-social', true),
  ('student-profile-image', 'student-profile-image', true)
ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public;

-- Create storage policies for each bucket
DO $$
BEGIN
  -- PRODUCTS bucket policies
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Authenticated upload products'
  ) THEN
    CREATE POLICY "Authenticated upload products"
      ON storage.objects FOR INSERT
      TO authenticated
      WITH CHECK (bucket_id = 'products');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Authenticated update products'
  ) THEN
    CREATE POLICY "Authenticated update products"
      ON storage.objects FOR UPDATE
      TO authenticated
      USING (bucket_id = 'products')
      WITH CHECK (bucket_id = 'products');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Authenticated delete products'
  ) THEN
    CREATE POLICY "Authenticated delete products"
      ON storage.objects FOR DELETE
      TO authenticated
      USING (bucket_id = 'products');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Public read products'
  ) THEN
    CREATE POLICY "Public read products"
      ON storage.objects FOR SELECT
      USING (bucket_id = 'products');
  END IF;

  -- ASSETS bucket policies
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Authenticated upload assets'
  ) THEN
    CREATE POLICY "Authenticated upload assets"
      ON storage.objects FOR INSERT
      TO authenticated
      WITH CHECK (bucket_id = 'assets');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Authenticated update assets'
  ) THEN
    CREATE POLICY "Authenticated update assets"
      ON storage.objects FOR UPDATE
      TO authenticated
      USING (bucket_id = 'assets')
      WITH CHECK (bucket_id = 'assets');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Authenticated delete assets'
  ) THEN
    CREATE POLICY "Authenticated delete assets"
      ON storage.objects FOR DELETE
      TO authenticated
      USING (bucket_id = 'assets');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Public read assets'
  ) THEN
    CREATE POLICY "Public read assets"
      ON storage.objects FOR SELECT
      USING (bucket_id = 'assets');
  END IF;

  -- AD-IMAGE bucket policies
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Authenticated upload ad-image'
  ) THEN
    CREATE POLICY "Authenticated upload ad-image"
      ON storage.objects FOR INSERT
      TO authenticated
      WITH CHECK (bucket_id = 'ad-image');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Authenticated update ad-image'
  ) THEN
    CREATE POLICY "Authenticated update ad-image"
      ON storage.objects FOR UPDATE
      TO authenticated
      USING (bucket_id = 'ad-image')
      WITH CHECK (bucket_id = 'ad-image');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Authenticated delete ad-image'
  ) THEN
    CREATE POLICY "Authenticated delete ad-image"
      ON storage.objects FOR DELETE
      TO authenticated
      USING (bucket_id = 'ad-image');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Public read ad-image'
  ) THEN
    CREATE POLICY "Public read ad-image"
      ON storage.objects FOR SELECT
      USING (bucket_id = 'ad-image');
  END IF;

  -- CHANNEL-VIDEO bucket policies
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Authenticated upload channel-video'
  ) THEN
    CREATE POLICY "Authenticated upload channel-video"
      ON storage.objects FOR INSERT
      TO authenticated
      WITH CHECK (bucket_id = 'channel-video');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Authenticated update channel-video'
  ) THEN
    CREATE POLICY "Authenticated update channel-video"
      ON storage.objects FOR UPDATE
      TO authenticated
      USING (bucket_id = 'channel-video')
      WITH CHECK (bucket_id = 'channel-video');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Authenticated delete channel-video'
  ) THEN
    CREATE POLICY "Authenticated delete channel-video"
      ON storage.objects FOR DELETE
      TO authenticated
      USING (bucket_id = 'channel-video');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Public read channel-video'
  ) THEN
    CREATE POLICY "Public read channel-video"
      ON storage.objects FOR SELECT
      USING (bucket_id = 'channel-video');
  END IF;

  -- VINDI-SOCIAL bucket policies
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Authenticated upload vindi-social'
  ) THEN
    CREATE POLICY "Authenticated upload vindi-social"
      ON storage.objects FOR INSERT
      TO authenticated
      WITH CHECK (bucket_id = 'vindi-social');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Authenticated update vindi-social'
  ) THEN
    CREATE POLICY "Authenticated update vindi-social"
      ON storage.objects FOR UPDATE
      TO authenticated
      USING (bucket_id = 'vindi-social')
      WITH CHECK (bucket_id = 'vindi-social');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Authenticated delete vindi-social'
  ) THEN
    CREATE POLICY "Authenticated delete vindi-social"
      ON storage.objects FOR DELETE
      TO authenticated
      USING (bucket_id = 'vindi-social');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Public read vindi-social'
  ) THEN
    CREATE POLICY "Public read vindi-social"
      ON storage.objects FOR SELECT
      USING (bucket_id = 'vindi-social');
  END IF;

  -- STUDENT PROFILE IMAGE bucket policies
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Authenticated upload student-profile-image'
  ) THEN
    CREATE POLICY "Authenticated upload student-profile-image"
      ON storage.objects FOR INSERT
      TO authenticated
      WITH CHECK (bucket_id = 'student-profile-image');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Authenticated update student-profile-image'
  ) THEN
    CREATE POLICY "Authenticated update student-profile-image"
      ON storage.objects FOR UPDATE
      TO authenticated
      USING (bucket_id = 'student-profile-image')
      WITH CHECK (bucket_id = 'student-profile-image');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Authenticated delete student-profile-image'
  ) THEN
    CREATE POLICY "Authenticated delete student-profile-image"
      ON storage.objects FOR DELETE
      TO authenticated
      USING (bucket_id = 'student-profile-image');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Public read student-profile-image'
  ) THEN
    CREATE POLICY "Public read student-profile-image"
      ON storage.objects FOR SELECT
      USING (bucket_id = 'student-profile-image');
  END IF;
END $$;

ALTER TABLE IF EXISTS public.profiles
  ADD COLUMN IF NOT EXISTS phone VARCHAR(20),
  ADD COLUMN IF NOT EXISTS bio TEXT,
  ADD COLUMN IF NOT EXISTS avatar_url TEXT,
  ADD COLUMN IF NOT EXISTS occupation TEXT;

CREATE TABLE IF NOT EXISTS public.social_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID REFERENCES public.schools(id) ON DELETE CASCADE,
  author_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  content TEXT,
  media_url TEXT,
  visibility TEXT DEFAULT 'public',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_social_posts_school_id ON public.social_posts(school_id);
CREATE INDEX IF NOT EXISTS idx_social_posts_author_id ON public.social_posts(author_id);

ALTER TABLE public.social_posts ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.social_posts TO authenticated;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'social_posts' AND policyname = 'social_posts_insert_authenticated'
  ) THEN
    CREATE POLICY "social_posts_insert_authenticated"
      ON public.social_posts FOR INSERT
      TO authenticated
      WITH CHECK (author_id = auth.uid() AND school_id IS NOT NULL);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'social_posts' AND policyname = 'social_posts_select_school'
  ) THEN
    CREATE POLICY "social_posts_select_school"
      ON public.social_posts FOR SELECT
      TO authenticated
      USING (school_id IN (SELECT school_id FROM public.profiles WHERE id = auth.uid()));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'social_posts' AND policyname = 'social_posts_update_own'
  ) THEN
    CREATE POLICY "social_posts_update_own"
      ON public.social_posts FOR UPDATE
      TO authenticated
      USING (author_id = auth.uid())
      WITH CHECK (author_id = auth.uid());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'social_posts' AND policyname = 'social_posts_delete_own'
  ) THEN
    CREATE POLICY "social_posts_delete_own"
      ON public.social_posts FOR DELETE
      TO authenticated
      USING (author_id = auth.uid());
  END IF;
END $$;

ALTER TABLE IF EXISTS public.social_posts
  ADD COLUMN IF NOT EXISTS post_type TEXT DEFAULT 'update',
  ADD COLUMN IF NOT EXISTS event_title TEXT,
  ADD COLUMN IF NOT EXISTS event_date TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS location TEXT;

CREATE TABLE IF NOT EXISTS public.social_post_likes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID NOT NULL REFERENCES public.social_posts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(post_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.social_post_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID NOT NULL REFERENCES public.social_posts(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_social_post_likes_post_id ON public.social_post_likes(post_id);
CREATE INDEX IF NOT EXISTS idx_social_post_comments_post_id ON public.social_post_comments(post_id);

ALTER TABLE public.social_post_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_post_comments ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, DELETE ON public.social_post_likes TO authenticated;
GRANT SELECT, INSERT ON public.social_post_comments TO authenticated;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'social_post_likes' AND policyname = 'social_post_likes_select_authenticated'
  ) THEN
    CREATE POLICY "social_post_likes_select_authenticated"
      ON public.social_post_likes FOR SELECT TO authenticated USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'social_post_likes' AND policyname = 'social_post_likes_insert_authenticated'
  ) THEN
    CREATE POLICY "social_post_likes_insert_authenticated"
      ON public.social_post_likes FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'social_post_likes' AND policyname = 'social_post_likes_delete_own'
  ) THEN
    CREATE POLICY "social_post_likes_delete_own"
      ON public.social_post_likes FOR DELETE TO authenticated USING (user_id = auth.uid());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'social_post_comments' AND policyname = 'social_post_comments_select_authenticated'
  ) THEN
    CREATE POLICY "social_post_comments_select_authenticated"
      ON public.social_post_comments FOR SELECT TO authenticated USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'social_post_comments' AND policyname = 'social_post_comments_insert_authenticated'
  ) THEN
    CREATE POLICY "social_post_comments_insert_authenticated"
      ON public.social_post_comments FOR INSERT TO authenticated WITH CHECK (author_id = auth.uid());
  END IF;
END $$;
