CREATE TABLE IF NOT EXISTS public.billing_company_profiles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  tax_id TEXT NOT NULL DEFAULT '',
  logo_url TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.billing_company_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own billing company profile" ON public.billing_company_profiles;
DROP POLICY IF EXISTS "Users can insert own billing company profile" ON public.billing_company_profiles;
DROP POLICY IF EXISTS "Users can update own billing company profile" ON public.billing_company_profiles;
DROP POLICY IF EXISTS "Users can delete own billing company profile" ON public.billing_company_profiles;

CREATE POLICY "Users can view own billing company profile"
  ON public.billing_company_profiles FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own billing company profile"
  ON public.billing_company_profiles FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own billing company profile"
  ON public.billing_company_profiles FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own billing company profile"
  ON public.billing_company_profiles FOR DELETE
  USING (auth.uid() = user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.billing_company_profiles TO authenticated;