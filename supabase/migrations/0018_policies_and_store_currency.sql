-- Add currency field to stores table
ALTER TABLE public.stores ADD COLUMN IF NOT EXISTS currency TEXT DEFAULT 'USD';

-- Create table for storing Terms of Service and Refund Policies
CREATE TABLE IF NOT EXISTS public.store_policies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid REFERENCES public.stores(id) ON DELETE CASCADE,
  terms_of_service TEXT,
  refund_policy TEXT,
  updated_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Create table for system-wide policies (for stores without custom policies)
CREATE TABLE IF NOT EXISTS public.system_policies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  policy_type TEXT NOT NULL UNIQUE, -- 'terms_of_service', 'refund_policy'
  content TEXT NOT NULL,
  updated_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_store_policies_store_id ON public.store_policies(store_id);
CREATE INDEX IF NOT EXISTS idx_system_policies_type ON public.system_policies(policy_type);

-- Add soft delete support to users table for cascading deletes
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
CREATE INDEX IF NOT EXISTS idx_users_deleted_at ON public.users(deleted_at);
