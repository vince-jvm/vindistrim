-- Store records used by My Store and the public storefront.

CREATE TABLE IF NOT EXISTS public.stores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  logo_url text,
  email text,
  phone text,
  currency text NOT NULL DEFAULT 'USD',
  banking_details jsonb,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.stores
  ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES public.users(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS name text,
  ADD COLUMN IF NOT EXISTS description text,
  ADD COLUMN IF NOT EXISTS logo_url text,
  ADD COLUMN IF NOT EXISTS email text,
  ADD COLUMN IF NOT EXISTS phone text,
  ADD COLUMN IF NOT EXISTS currency text DEFAULT 'USD',
  ADD COLUMN IF NOT EXISTS banking_details jsonb,
  ADD COLUMN IF NOT EXISTS is_active boolean DEFAULT true,
  ADD COLUMN IF NOT EXISTS created_at timestamptz DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();

CREATE INDEX IF NOT EXISTS idx_stores_user_id ON public.stores(user_id);
CREATE INDEX IF NOT EXISTS idx_stores_active ON public.stores(is_active);

CREATE OR REPLACE FUNCTION public.set_stores_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS set_stores_updated_at ON public.stores;
CREATE TRIGGER set_stores_updated_at
  BEFORE UPDATE ON public.stores
  FOR EACH ROW
  EXECUTE FUNCTION public.set_stores_updated_at();

ALTER TABLE public.stores ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read active stores" ON public.stores;
CREATE POLICY "Public read active stores"
  ON public.stores FOR SELECT
  USING (
    is_active = true
    OR user_id = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.users
      WHERE users.id = auth.uid()
        AND (users.is_admin::text IN ('true', 't', '1') OR users.role IN ('admin', 'super_admin', 'super'))
    )
  );

DROP POLICY IF EXISTS "Store owners and admins insert stores" ON public.stores;
CREATE POLICY "Store owners and admins insert stores"
  ON public.stores FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.users
      WHERE users.id = auth.uid()
        AND (users.is_admin::text IN ('true', 't', '1') OR users.role IN ('admin', 'super_admin', 'super'))
    )
  );

DROP POLICY IF EXISTS "Store owners and admins update stores" ON public.stores;
CREATE POLICY "Store owners and admins update stores"
  ON public.stores FOR UPDATE
  TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.users
      WHERE users.id = auth.uid()
        AND (users.is_admin::text IN ('true', 't', '1') OR users.role IN ('admin', 'super_admin', 'super'))
    )
  )
  WITH CHECK (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.users
      WHERE users.id = auth.uid()
        AND (users.is_admin::text IN ('true', 't', '1') OR users.role IN ('admin', 'super_admin', 'super'))
    )
  );

DROP POLICY IF EXISTS "Store owners and admins delete stores" ON public.stores;
CREATE POLICY "Store owners and admins delete stores"
  ON public.stores FOR DELETE
  TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.users
      WHERE users.id = auth.uid()
        AND (users.is_admin::text IN ('true', 't', '1') OR users.role IN ('admin', 'super_admin', 'super'))
    )
  );