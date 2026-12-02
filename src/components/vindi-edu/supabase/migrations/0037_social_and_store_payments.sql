-- Migration: Add social posts, extend schools/profiles/invitations for e-store and payments
-- 1) social_posts table for school social feed
-- 2) extensions to schools, profiles, invitations
-- 3) store payout / accounts tables for payments

-- 1. Create social posts table
CREATE TABLE IF NOT EXISTS public.social_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID REFERENCES public.schools(id) ON DELETE CASCADE,
  author_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  content TEXT,
  media_url TEXT,
  visibility TEXT DEFAULT 'public', -- public, school-only
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_social_posts_school_id ON public.social_posts(school_id);
CREATE INDEX IF NOT EXISTS idx_social_posts_author_id ON public.social_posts(author_id);

-- 2. Extend schools table for e-store settings and payment routing
ALTER TABLE public.schools
  ADD COLUMN IF NOT EXISTS primary_color TEXT,
  ADD COLUMN IF NOT EXISTS estore_enabled BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS estore_name TEXT,
  ADD COLUMN IF NOT EXISTS estore_default_account UUID REFERENCES public.store_accounts(id) ON DELETE SET NULL;

-- 3. Extend profiles to include teacher subjects and assigned classes
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS subjects TEXT[],
  ADD COLUMN IF NOT EXISTS assigned_classes UUID[];

-- 4. Extend invitations to persist subjects/assigned_classes where available
ALTER TABLE public.invitations
  ADD COLUMN IF NOT EXISTS subjects TEXT[],
  ADD COLUMN IF NOT EXISTS assigned_classes UUID[];

-- 5. Create store_accounts table to store payout/payment destination info
CREATE TABLE IF NOT EXISTS public.store_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_profile_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  school_id UUID REFERENCES public.schools(id) ON DELETE CASCADE,
  provider TEXT, -- e.g., 'stripe', 'bank_transfer'
  provider_account_id TEXT, -- ID in provider system (optional)
  account_data JSONB, -- encrypted or tokenized account details (store metadata only)
  is_primary BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_store_accounts_owner ON public.store_accounts(owner_profile_id);
CREATE INDEX IF NOT EXISTS idx_store_accounts_school ON public.store_accounts(school_id);

-- 6. Create store_payouts table to record payouts / orders
CREATE TABLE IF NOT EXISTS public.store_payouts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID REFERENCES public.schools(id) ON DELETE CASCADE,
  store_account_id UUID REFERENCES public.store_accounts(id) ON DELETE SET NULL,
  amount NUMERIC(12,2) NOT NULL,
  currency TEXT DEFAULT 'USD',
  reference TEXT,
  status TEXT DEFAULT 'pending', -- pending, completed, failed
  metadata JSONB,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_store_payouts_school ON public.store_payouts(school_id);

-- 7. RLS / Grant basics: allow authenticated to insert/select social_posts and their own store_accounts
GRANT SELECT, INSERT, UPDATE ON public.social_posts TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.store_accounts TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.store_payouts TO authenticated;

-- 8. Optional: create simple policies allowing users to manage their own store_accounts
ALTER TABLE public.store_accounts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "store_accounts_owner_manage" ON public.store_accounts FOR ALL
  USING (owner_profile_id = (SELECT id FROM public.profiles WHERE id = auth.uid()))
  WITH CHECK (owner_profile_id = (SELECT id FROM public.profiles WHERE id = auth.uid()));

-- 9. Social posts RLS: school members can insert/select posts
ALTER TABLE public.social_posts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "social_posts_insert_authenticated" ON public.social_posts FOR INSERT
  WITH CHECK (
    author_id = auth.uid() AND
    school_id IS NOT NULL
  );

CREATE POLICY "social_posts_select_school" ON public.social_posts FOR SELECT
  USING (
    school_id IN (
      SELECT school_id FROM public.profiles WHERE id = auth.uid()
    )
  );

-- 10. Ensure announcements_extended.image_url exists (safe create)
ALTER TABLE IF EXISTS public.announcements_extended
  ADD COLUMN IF NOT EXISTS image_url TEXT;

-- 11. Final notes
-- After running this migration, clear schema cache in Supabase dashboard if needed.
